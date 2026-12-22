import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { PNG } from "pngjs";

import { activate, launchApp, resize } from "../harness";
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
  await page.getByRole("spinbutton", { name: "Target width" }).fill("32");
  await page.getByRole("spinbutton", { name: "Target height" }).fill("32");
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
      panel.getByText("Auto samples grid centers", { exact: false })
    ).toBeInViewport({ ratio: 0.99 });
    const area = sampling.getByRole("button", {
      name: "Area sampling",
      exact: true,
    });
    await area.click();
    await expect(area).toHaveAttribute("aria-pressed", "true");
    await expect(
      panel.getByText("Blends covered pixels", { exact: false })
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
      "grid 32×32 · saved"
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
    await s.capture("grid-actual-size-32");

    await dock.getByRole("button", { name: "Scale", exact: true }).click();
    await expect(
      panel.getByRole("group", { name: "Scale factor" }).locator("output")
    ).toHaveText("2×");
    await expect(panel.getByLabel("Output")).toContainText("64×64");
    const scaleApprove = active.getByRole("button", { name: /^Approve C-/u });
    await activate(scaleApprove);
    const scaleApproval = active.getByRole("dialog", {
      name: "Approve new Asset",
    });
    await expect(scaleApproval).toContainText(/Saved Candidate C-.*32 × 32/u);
    await expect(
      scaleApproval.getByRole("img", { name: "Candidate to approve" })
    ).toHaveJSProperty("naturalWidth", 32);
    await s.capture("scale-2x-preview");
    await scaleApproval
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await activate(panel.getByRole("button", { name: "Apply 2×" }));
    await expect(active.getByLabel("Lineage")).toContainText(
      "2× scale · saved"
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
    await expect(
      panel.getByText("Native alpha detected", { exact: true })
    ).toBeVisible();
    await activate(panel.getByRole("button", { name: "Set threshold" }));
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
    const approve = active.getByRole("button", { name: /^Approve C-/u });
    await activate(approve);
    const approval = active.getByRole("dialog", { name: "Approve new Asset" });
    await expect(approval).toBeVisible();
    await s.capture("unapplied-alpha-approval");
    await expect(after).toContainText(/32×32.*not applied/u);
    await expect(approval).toContainText(/Saved Candidate C-.*32 × 32/u);
    const savedPreview = approval.getByRole("img", {
      name: "Candidate to approve",
    });
    await expect(savedPreview).toHaveJSProperty("naturalWidth", 32);
    const savedPixel = await savedPreview.evaluate(
      (image: HTMLImageElement) => {
        const context = new OffscreenCanvas(
          image.naturalWidth,
          image.naturalHeight
        ).getContext("2d");
        context?.drawImage(image, 0, 0);
        return context?.getImageData(30, 6, 1, 1).data[3];
      }
    );
    expect(savedPixel).toBe(64);
    await approval.getByRole("button", { name: "Cancel", exact: true }).click();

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

test("Scale guides an alpha-only potion to Grid and exports identical RGBA blocks", async () => {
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
    await activate(panel.getByRole("button", { name: "Set threshold" }));
    await activate(panel.getByRole("button", { name: "Apply 128" }));
    await expect(active.getByLabel("Lineage")).toContainText(
      "Alpha 128 · saved"
    );
    await dock.getByRole("button", { name: "Scale", exact: true }).click();
    const scale = panel.getByRole("button", { name: "Apply 2×" });
    await s.capture("scale-after-alpha");
    if (await scale.isEnabled()) {
      await activate(scale);
      await expect(
        panel.getByText("The corrected Candidate is unavailable", {
          exact: false,
        })
      ).toBeVisible();
      await s.capture("scale-rejected-on-save");
    }
    await expect(scale).toBeDisabled();
    await activate(panel.getByRole("button", { name: "Open Grid" }));
    await activate(panel.getByRole("button", { name: "Apply grid" }));
    await expect(active.getByLabel("Lineage")).toContainText(
      "grid 32×32 · saved"
    );
    const grid = PNG.sync.read(
      readFileSync(resolve(await currentResult(editor, assets), "result.png"))
    );
    await dock.getByRole("button", { name: "Scale", exact: true }).click();
    await expect(scale).toBeEnabled();
    await activate(scale);
    await expect(active.getByLabel("Lineage")).toContainText(
      "2× scale · saved"
    );
    await activate(active.getByRole("button", { name: /^Approve C-/u }));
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
    expect([grid.width, grid.height, exported.width, exported.height]).toEqual([
      32, 32, 64, 64,
    ]);
    const repeated = Buffer.from(
      exported.data.map((_, index) => {
        const x = Math.floor(index / 4) % 64;
        const y = Math.floor(index / (64 * 4));
        return (
          grid.data[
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
      "Decoded the written PNG as straight RGBA and compared all 1,024 blocks against the saved 32 × 32 grid."
    );
  } finally {
    await s.close();
  }
});
