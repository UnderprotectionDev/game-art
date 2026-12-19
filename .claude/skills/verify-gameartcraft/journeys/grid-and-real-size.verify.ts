import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { activate, launchApp } from "../harness";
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
    const area = panel.getByRole("button", {
      name: "Area sampling",
      exact: true,
    });
    await area.click();
    await expect(area).toHaveAttribute("aria-pressed", "true");
    await expect(
      panel.getByRole("button", { name: "Apply grid" })
    ).toBeEnabled();
    await s.capture("area-sampling-preview");
    await area.click();
    await expect(area).toHaveAttribute("aria-pressed", "false");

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
    await s.capture("scale-2x-preview");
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
