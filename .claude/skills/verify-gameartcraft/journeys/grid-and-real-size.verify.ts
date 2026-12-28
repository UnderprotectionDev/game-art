import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { PNG } from "pngjs";

import { activate, launchApp, resize, test } from "../harness";
import type { Session } from "../harness";

const fixtures = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures"
);

async function importIntoEditor(s: Session, name: string, fixture: string) {
  const { page } = s;
  await s.pickPath(s.projectFolder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill(name);
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await s.pickPath(fixture);
  await activate(page.getByRole("button", { name: "Import PNG" }).first());
  await page.getByRole("button", { name: "Custom" }).press("Enter");
  await page.getByRole("spinbutton", { name: "Sprite width" }).fill("32");
  await page.getByRole("spinbutton", { name: "Sprite height" }).fill("32");
  await activate(page.getByRole("button", { name: "Import and edit" }));

  const editor = page.getByRole("region", { name: "Image editor" });
  const dock = editor.getByRole("toolbar", { name: "Editor tools" });
  const active = editor.locator(".editor-tool-mount:not([hidden])");
  const panel = active.locator(".editor-inspector");
  await expect(editor).toBeVisible();
  return { editor, dock, active, panel };
}

async function currentResult(editor: Locator, assets: string) {
  const id = await editor.getAttribute("data-result-id");
  if (id === null || id === "") {
    throw new Error("Editor Candidate identity is missing");
  }
  return resolve(assets, id);
}

async function decodePng(page: Page, path: string) {
  return await page.evaluate(
    async (bytes) => {
      const bitmap = await createImageBitmap(
        new Blob([new Uint8Array(bytes)], { type: "image/png" })
      );
      const { width, height } = bitmap;
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("Canvas unavailable");
      }
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      return {
        width,
        height,
        rgba: [...context.getImageData(0, 0, width, height).data],
      };
    },
    [...readFileSync(path)]
  );
}

async function expectRealSize(canvas: Locator, width: number, height: number) {
  await expect
    .poll(
      async () =>
        await canvas.evaluate((element: HTMLCanvasElement) => {
          const bounds = element.getBoundingClientRect();
          return {
            width: element.width,
            height: element.height,
            physicalWidth: Math.round(bounds.width * window.devicePixelRatio),
            physicalHeight: Math.round(bounds.height * window.devicePixelRatio),
          };
        })
    )
    .toEqual({ width, height, physicalWidth: width, physicalHeight: height });
}

async function expectNoJobs(s: Session, editor: Locator) {
  await activate(
    editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
  );
  await s.page.getByRole("tab", { name: "Jobs", exact: true }).click();
  await expect(
    s.page.getByRole("heading", { name: "Your next asset starts here" })
  ).toBeVisible();
  await s.capture("no-generation-jobs");
}

test("offline grid correction saves 32 × 32 and integer scaling preserves every 2 × 2 block at 64 × 64", async () => {
  const s = await launchApp();
  try {
    const fixture = resolve(fixtures, "pixel-grid-soft.png");
    const { editor, dock, active, panel } = await importIntoEditor(
      s,
      "Grid and scale",
      fixture
    );
    const assets = resolve(s.projectFolder, "assets");
    const sourceDir = await currentResult(editor, assets);
    const sourcePath = resolve(sourceDir, "source.png");
    const sourceRecordPath = resolve(sourceDir, "source.generation.json");
    const sourceRecord = readFileSync(sourceRecordPath);
    await dock.getByRole("button", { name: "Grid", exact: true }).click();
    const preset = panel
      .getByRole("group", { name: "Target size" })
      .getByRole("button", { name: "32", exact: true });
    await preset.click();
    await expect(preset).toHaveAttribute("aria-pressed", "true");
    await s.capture("grid-target-32-selected");
    await resize(s.app, s.page, [774, 820]);
    const sampling = panel.getByRole("group", { name: "Grid sampling" });
    const auto = sampling.getByRole("button", { name: "Auto", exact: true });
    await s.capture("sampling-auto-at-774");
    await expect(auto).toHaveAttribute("aria-pressed", "true");
    await expect(
      panel.getByText("Uses the image’s own pixel grid", { exact: false })
    ).toBeInViewport({ ratio: 0.99 });
    const area = sampling.getByRole("button", {
      name: "Area sampling",
      exact: true,
    });
    await area.click();
    await expect(area).toHaveAttribute("aria-pressed", "true");
    await expect(
      panel.getByText("Shrinks by the area", { exact: false })
    ).toBeInViewport({ ratio: 0.99 });
    await expect(
      panel.getByRole("button", { name: "Apply grid" })
    ).toBeEnabled();
    await s.capture("area-sampling-preview");
    await auto.click();
    await expect(area).toHaveAttribute("aria-pressed", "false");
    await expect(auto).toHaveAttribute("aria-pressed", "true");
    await resize(s.app, s.page, [1440, 900]);

    await activate(panel.getByRole("button", { name: "Apply grid" }));
    await expect(active.getByLabel("Lineage")).toContainText(
      /Grid 32×32 (?:· .*)?· saved/u
    );
    const gridDir = await currentResult(editor, assets);
    expect(gridDir).not.toBe(sourceDir);
    const gridPath = resolve(gridDir, "result.png");
    const gridBytes = readFileSync(gridPath);
    const gridRecordPath = resolve(gridDir, "result.generation.json");
    const gridRecord = readFileSync(gridRecordPath);
    expect(JSON.parse(gridRecord.toString("utf-8"))).toMatchObject({
      local: {
        operation: "pixelGrid",
        parameters: { targetSize: { width: 32, height: 32 } },
      },
    });
    const grid = await decodePng(s.page, gridPath);
    expect([grid.width, grid.height]).toEqual([32, 32]);
    expect(grid.rgba.slice(0, 4)).toEqual([230, 40, 30, 255]);
    writeFileSync(test.info().outputPath("grid-32.png"), gridBytes);
    s.note(
      "Decoded the saved 32 × 32 grid PNG from disk and checked its known first pixel. The sidecar recorded the 32 × 32 target. Evidence copy: grid-32.png."
    );
    await s.capture("grid-32-saved");

    await dock.getByRole("button", { name: "Inspect", exact: true }).click();
    const actual = editor.getByRole("button", { name: "1:1", exact: true });
    await actual.click();
    const result = editor.getByRole("img", { name: /^C-\w{4} result$/u });
    await expectRealSize(result, 32, 32);
    await editor.getByRole("button", { name: "Zoom in", exact: true }).click();
    await expect(actual).toHaveAttribute("aria-pressed", "false");
    await s.capture("grid-result-zoomed-in");
    await actual.click();
    await expect(actual).toHaveAttribute("aria-pressed", "true");
    await expectRealSize(result, 32, 32);
    const imageSize = panel.getByLabel("Image size");
    await expect(imageSize.getByRole("term")).toHaveText([
      "Source",
      "Target",
      "Actual",
    ]);
    await expect(imageSize.getByRole("definition")).toHaveText([
      "128×128",
      "32×32",
      "32×32",
    ]);
    const trueSize = editor.getByRole("region", { name: "True size" });
    const devicePixels = async (name: string) =>
      await trueSize
        .getByRole("img", { name })
        .evaluate(
          (image) =>
            image.getBoundingClientRect().width * window.devicePixelRatio
        );
    await expect.poll(async () => await devicePixels("1× preview")).toBe(32);
    await expect.poll(async () => await devicePixels("2× preview")).toBe(64);
    await s.capture("grid-actual-size-32");

    await dock.getByRole("button", { name: "Scale", exact: true }).click();
    await expect(
      panel.getByRole("group", { name: "Scale factor" }).locator("output")
    ).toHaveText("2×");
    await expect(panel.getByLabel("Size", { exact: true })).toContainText(
      "64×64"
    );
    const scaleApprove = active.getByRole("button", { name: /^Keep C-/u });
    await s.capture("scale-2x-preview");
    await activate(scaleApprove);
    // The 64 × 64 preview is not saved, so Keep asks and then shows 32 × 32.
    await activate(
      s.page.getByRole("button", { name: /^Keep C-.* without it$/u })
    );
    const scaleApproval = active.getByRole("dialog", {
      name: "Approve new Asset",
    });
    await expect(scaleApproval).toContainText("32 × 32 px");
    await expect(
      active.getByRole("region", { name: "After image" })
    ).toContainText("32×32");
    await scaleApproval
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await dock.getByRole("button", { name: "Scale", exact: true }).click();
    await activate(panel.getByRole("button", { name: "Apply 2×" }));
    await expect(active.getByLabel("Lineage")).toContainText(
      "Scale 2× · saved"
    );
    const scaledDir = await currentResult(editor, assets);
    expect(scaledDir).not.toBe(gridDir);
    const scaledPath = resolve(scaledDir, "result.png");
    const scaled = await decodePng(s.page, scaledPath);
    expect([scaled.width, scaled.height]).toEqual([64, 64]);
    const expected = Array.from(scaled.rgba, (_, index) => {
      const pixel = Math.floor(index / 4);
      const x = pixel % scaled.width;
      const y = Math.floor(pixel / scaled.width);
      return grid.rgba[
        (Math.floor(y / 2) * grid.width + Math.floor(x / 2)) * 4 + (index % 4)
      ];
    });
    expect(scaled.rgba).toEqual(expected);
    writeFileSync(
      test.info().outputPath("scaled-64.png"),
      readFileSync(scaledPath)
    );
    await s.capture("scale-after-save");
    const scaleAfter = active.getByRole("region", { name: "After image" });
    await expect(scaleAfter).toContainText(/C-.*64×64.*saved/u);
    await expect(scaleAfter).not.toContainText("128×128");
    await activate(scaleApprove);
    await expect(scaleApproval).toContainText("64 × 64 px");
    await s.capture("saved-scale-approval");
    await scaleApproval
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await dock.getByRole("button", { name: "Inspect", exact: true }).click();
    await actual.click();
    await expectRealSize(result, 64, 64);
    await s.capture("scaled-actual-size-64");

    expect(readFileSync(sourcePath)).toEqual(readFileSync(fixture));
    expect(readFileSync(sourceRecordPath)).toEqual(sourceRecord);
    expect(readFileSync(gridPath)).toEqual(gridBytes);
    expect(readFileSync(gridRecordPath)).toEqual(gridRecord);
    s.note(
      "All 4,096 decoded display RGBA pixels formed exact 2 × 2 blocks of the grid PNG. Canvas readback uses premultiplied alpha. Source, grid PNG and both prior sidecars retained their bytes. The 1:1 canvas and device-pixel bounds matched both disk sizes. Evidence copy: scaled-64.png."
    );
    await expectNoJobs(s, editor);
    await s.page.getByRole("tab", { name: "Library", exact: true }).click();
    await activate(s.page.getByRole("button", { name: "Inspect PNG" }));
    const viewer = s.page.getByRole("group", {
      name: "Export file",
      exact: true,
    });
    const fileCanvas = viewer.getByRole("img", { name: "Export file preview" });
    const reopenPng = async (path: string, size: number) => {
      const original = readFileSync(path);
      await s.pickPath(path);
      await activate(s.page.getByRole("button", { name: "Open exported PNG" }));
      await expect(
        viewer.getByText(`Actual Size ${size} × ${size} px`)
      ).toBeVisible();
      await expect(viewer.getByRole("button", { name: "1:1" })).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      await expectRealSize(fileCanvas, size, size);
      expect(readFileSync(path)).toEqual(original);
      await s.capture(`reopened-png-${size}-at-actual-size`);
    };
    await reopenPng(gridPath, 32);
    await reopenPng(scaledPath, 64);
    s.note(
      "Inspect PNG reopened both saved files at 32 × 32 and 64 × 64, with a 1:1 physical canvas and unchanged file bytes."
    );
  } finally {
    await s.close();
  }
});

test("lowering a saved alpha threshold restores the knight tip at 1:1 without a generation job", async () => {
  const s = await launchApp();
  try {
    const fixture = resolve(
      fixtures,
      "background-transparency/knight-native.png"
    );
    const { editor, dock, active, panel } = await importIntoEditor(
      s,
      "Knight alpha",
      fixture
    );
    const assets = resolve(s.projectFolder, "assets");
    const sourceDir = await currentResult(editor, assets);
    const sourcePath = resolve(sourceDir, "source.png");
    await dock.getByRole("button", { name: "Alpha", exact: true }).click();
    const canvas = active.getByRole("img", { name: "Alpha threshold preview" });
    const actual = editor.getByRole("button", { name: "1:1", exact: true });
    await actual.click();
    await expect(actual).toHaveAttribute("aria-pressed", "true");
    await expectRealSize(canvas, 32, 32);
    const tip = async () =>
      await canvas.evaluate((element: HTMLCanvasElement) => [
        ...(element.getContext("2d")?.getImageData(30, 6, 1, 1).data ?? []),
      ]);
    const cutoff = panel.getByRole("textbox", { name: "Alpha cutoff (0–255)" });
    await cutoff.fill("32");
    await expect.poll(tip).toEqual([209, 226, 235, 255]);
    await s.capture("tip-visible-at-32-cutoff");
    const after = active.getByRole("region", { name: "After image" });
    const approve = active.getByRole("button", { name: /^Keep C-/u });
    await activate(approve);
    const unapplied = s.page.getByRole("dialog", {
      name: "This preview isn’t applied yet",
    });
    await expect(unapplied).toContainText("an alpha cutoff of 32");
    await s.capture("unapplied-alpha-keep-choice");
    await activate(
      unapplied.getByRole("button", { name: /^Keep C-.* without it$/u })
    );
    const approval = active.getByRole("dialog", { name: "Approve new Asset" });
    await expect(approval).toBeVisible();
    await s.capture("unapplied-alpha-approval");
    await expect(
      dock.getByRole("button", { name: "Inspect", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(approval).toContainText("32 × 32 px");
    await expect(after).toContainText("32×32");
    // The canvas is the saved image with its soft tip, not the 32 cutoff.
    const savedTip = async () =>
      await after
        .getByRole("img")
        .evaluate(
          (element: HTMLCanvasElement) =>
            element.getContext("2d")?.getImageData(30, 6, 1, 1).data[3]
        );
    await expect.poll(savedTip).toBe(64);
    await approval.getByRole("button", { name: "Cancel", exact: true }).click();
    // Approval shows the saved image, not the preview left in Alpha.
    await dock.getByRole("button", { name: "Alpha", exact: true }).click();
    await actual.click();

    await cutoff.fill("128");
    await expect.poll(tip).toEqual([0, 0, 0, 0]);
    await s.capture("tip-hidden-at-128-cutoff");
    const adoptedDir = await currentResult(editor, assets);
    await activate(panel.getByRole("button", { name: "Apply 128" }));
    await expect
      .poll(async () => await currentResult(editor, assets))
      .not.toBe(adoptedDir);
    const highDir = await currentResult(editor, assets);
    expect(
      JSON.parse(
        readFileSync(resolve(highDir, "result.generation.json"), "utf-8")
      )
    ).toMatchObject({
      local: { operation: "alphaThreshold", parameters: { threshold: 128 } },
    });
    const highPath = resolve(highDir, "result.png");
    const preservedPath = resolve(highDir, "pre-threshold.png");
    const highBytes = readFileSync(highPath);
    const preservedBytes = readFileSync(preservedPath);
    const tipIndex = (6 * 32 + 30) * 4;
    const high = await decodePng(s.page, highPath);
    const preserved = await decodePng(s.page, preservedPath);
    expect(high.rgba.slice(tipIndex, tipIndex + 4)).toEqual([0, 0, 0, 0]);
    expect(preserved.rgba[tipIndex + 3]).toBeGreaterThanOrEqual(32);
    expect(preserved.rgba[tipIndex + 3]).toBeLessThan(128);
    await s.capture("high-threshold-saved");

    await cutoff.fill("32");
    await actual.click();
    await expectRealSize(canvas, 32, 32);
    await expect.poll(tip).toEqual([209, 226, 235, 255]);
    await s.capture("lowering-saved-threshold-restores-tip");
    await activate(panel.getByRole("button", { name: "Apply 32" }));
    await expect
      .poll(async () => await currentResult(editor, assets))
      .not.toBe(highDir);
    const restoredDir = await currentResult(editor, assets);
    expect(restoredDir).not.toBe(sourceDir);
    expect(
      JSON.parse(
        readFileSync(resolve(restoredDir, "result.generation.json"), "utf-8")
      )
    ).toMatchObject({
      local: { operation: "alphaThreshold", parameters: { threshold: 32 } },
    });
    const restoredPath = resolve(restoredDir, "result.png");
    const restored = await decodePng(s.page, restoredPath);
    expect([restored.width, restored.height]).toEqual([32, 32]);
    expect(restored.rgba.slice(tipIndex, tipIndex + 4)).toEqual([
      209, 226, 235, 255,
    ]);
    expect(readFileSync(resolve(restoredDir, "pre-threshold.png"))).toEqual(
      preservedBytes
    );
    expect(readFileSync(highPath)).toEqual(highBytes);
    expect(readFileSync(preservedPath)).toEqual(preservedBytes);
    expect(readFileSync(sourcePath)).toEqual(readFileSync(fixture));
    writeFileSync(test.info().outputPath("cutoff-128.png"), highBytes);
    writeFileSync(test.info().outputPath("pre-threshold.png"), preservedBytes);
    writeFileSync(
      test.info().outputPath("cutoff-32.png"),
      readFileSync(restoredPath)
    );
    s.note(
      "The 128-cutoff PNG zeroed the tip at (30, 6). The 32-cutoff PNG restored it to [209, 226, 235, 255] and retained the same pre-threshold.png bytes. Both sidecars recorded their applied cutoff. The high-cutoff PNG and imported Source retained their bytes. Evidence copies: cutoff-128.png, pre-threshold.png, cutoff-32.png."
    );
    await s.capture("restored-threshold-saved");
    await expectNoJobs(s, editor);
  } finally {
    await s.close();
  }
});

test("Scale enlarges a native-size potion and exports identical RGBA blocks", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const { editor, dock, active, panel } = await importIntoEditor(
      s,
      "Potion scale",
      resolve(fixtures, "background-transparency/real/potion/gradual-32.png")
    );
    const assets = resolve(s.projectFolder, "assets");
    await dock.getByRole("button", { name: "Alpha", exact: true }).click();
    await expect(panel.getByText("Edges are already clean")).toBeVisible();
    await expect(panel.getByRole("slider")).toHaveCount(0);
    await dock.getByRole("button", { name: "Scale", exact: true }).click();
    const scale = panel.getByRole("button", { name: "Apply 2×" });
    await expect(scale).toBeEnabled();
    const sourcePath = resolve(
      await currentResult(editor, assets),
      "source.png"
    );
    const sourceBytes = readFileSync(sourcePath);
    const sprite = PNG.sync.read(sourceBytes);
    await s.capture("scale-native-sprite");
    await activate(scale);
    await expect(active.getByLabel("Lineage")).toContainText(
      "Scale 2× · saved"
    );
    expect(readFileSync(sourcePath)).toEqual(sourceBytes);
    await activate(active.getByRole("button", { name: /^Keep C-/u }));
    const approval = active.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Amber Potion");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await activate(
      editor
        .getByRole("navigation", { name: "Editor location" })
        .getByRole("button", { name: "Library" })
    );
    await page.getByRole("button", { name: /^All assets/u }).click();
    await page
      .getByRole("button", { name: "Amber Potion", exact: true })
      .click();
    const output = resolve(s.root, "potion-64.png");
    await s.saveTo(output);
    await activate(
      page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("button", { name: "Review export" })
    );
    const receipt = page.getByRole("region", { name: "PNG export" });
    await activate(
      receipt.getByRole("button", { name: "Export PNG", exact: true })
    );
    await expect(
      receipt.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    const exported = PNG.sync.read(readFileSync(output));
    expect([
      sprite.width,
      sprite.height,
      exported.width,
      exported.height,
    ]).toEqual([32, 32, 64, 64]);
    const repeated = Buffer.from(
      exported.data.map((_, index) => {
        const x = Math.floor(index / 4) % 64;
        const y = Math.floor(index / (64 * 4));
        return (
          sprite.data[
            4 * (Math.floor(y / 2) * 32 + Math.floor(x / 2)) + (index % 4)
          ] ?? 0
        );
      })
    );
    expect(exported.data).toEqual(repeated);
    writeFileSync(
      test.info().outputPath("potion-64.png"),
      readFileSync(output)
    );
    await s.capture("potion-export-readback");
    await activate(
      receipt.getByRole("button", { name: "Library", exact: true })
    );
    await page.getByRole("button", { name: /^Imported PNGs/u }).click();
    const related = page.getByRole("region", {
      name: "Approvals from this Source",
    });
    await expect(
      related.getByRole("button", { name: /^Amber Potion/u })
    ).toBeVisible();
    await s.capture("import-to-approved-potion");

    s.note(
      "Decoded the exported PNG as straight RGBA and compared all 1,024 blocks with the original 32 × 32 import. Scale was available before saving any Grid result."
    );
  } finally {
    await s.close();
  }
});

test("Bring back saves an edited sprite at its original size with partial alpha intact", async () => {
  const s = await launchApp();
  try {
    const sprite = new PNG({ width: 32, height: 32 });
    for (let index = 0; index < sprite.data.length; index += 4) {
      sprite.data.set([217, 50, 25, 255], index);
    }
    sprite.data.set([217, 50, 25, 90], 0);
    sprite.data.fill(0, 4, 8);
    const inputPath = resolve(s.root, "soft-sprite.png");
    const original = PNG.sync.write(sprite);
    writeFileSync(inputPath, original);
    const { editor, dock, active, panel } = await importIntoEditor(
      s,
      "Scale removal",
      inputPath
    );
    const assets = resolve(s.projectFolder, "assets");
    const sourcePath = resolve(
      await currentResult(editor, assets),
      "source.png"
    );
    await activate(dock.getByRole("button", { name: "Scale", exact: true }));
    await activate(
      panel.getByRole("button", { name: "Apply 2×", exact: true })
    );
    await expect(active.getByLabel("Lineage")).toContainText(
      "Scale 2× · saved"
    );

    await activate(dock.getByRole("button", { name: "Eraser", exact: true }));
    await activate(panel.getByRole("button", { name: "2 px", exact: true }));
    const canvas = active.getByRole("img", { name: "Eraser draft canvas" });
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    if (!box) {
      throw new Error("Missing Eraser canvas");
    }
    await s.page.mouse.click(
      box.x + box.width / 2 + 2,
      box.y + box.height / 2 + 2
    );
    await activate(
      active.getByRole("button", { name: "Save as new Candidate" })
    );
    await expect(active.getByLabel("Lineage")).toContainText(
      "1 stroke erased · saved"
    );
    const edited = await currentResult(editor, assets);
    const editedPng = PNG.sync.read(
      readFileSync(resolve(edited, "result.png"))
    );

    await activate(dock.getByRole("button", { name: "Scale", exact: true }));
    const bringBack = panel.getByRole("button", {
      name: "Bring back to 32×32",
    });
    await expect(bringBack).toBeEnabled();
    await s.capture("edited-scale-before-bring-back");
    await activate(bringBack);
    await expect(active.getByLabel("Lineage")).toContainText(
      "Scale removed · saved",
      { timeout: 20_000 }
    );
    await expect(panel.getByLabel("Size")).toContainText(/32×32.*32×32/u);

    const restored = await currentResult(editor, assets);
    const restoredPath = resolve(restored, "result.png");
    const output = PNG.sync.read(readFileSync(restoredPath));
    expect([output.width, output.height]).toEqual([32, 32]);
    expect(output.data[3]).toBe(90);
    expect(
      output.data.filter((value, index) => index % 4 === 3 && value === 0)
        .length
    ).toBe(2);
    const expected = Buffer.from(
      output.data.map((_, index) => {
        const pixel = Math.floor(index / 4);
        const x = (pixel % 32) * 2;
        const y = Math.floor(pixel / 32) * 2;
        return editedPng.data[(y * 64 + x) * 4 + (index % 4)] ?? 0;
      })
    );
    expect(output.data).toEqual(expected);
    expect(readFileSync(sourcePath)).toEqual(original);
    expect(
      readFileSync(resolve(restored, "result.generation.json"), "utf-8")
    ).toContain('"operation": "removeIntegerScale"');
    writeFileSync(
      test.info().outputPath("scale-removed-32.png"),
      readFileSync(restoredPath)
    );
    await s.capture("scale-removed-saved");
    await activate(editor.getByRole("button", { name: /^Undo/u }));
    expect(await currentResult(editor, assets)).toBe(edited);
    s.note(
      "Bring back saved a new Candidate. Its decoded RGBA matches the edited 2 × 2 blocks, retains alpha 90 and keeps the erased pixel clear. Undo brought back the edited scaled Candidate."
    );
  } finally {
    await s.close();
  }
});
