import { createHash } from "node:crypto";
import {
  cpSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";

import { activate, launchApp } from "../harness";

const fixture = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/populated-project"
);

async function sampleCenter(canvas: Locator) {
  return await canvas.evaluate((element: HTMLCanvasElement) => [
    ...(element
      .getContext("2d")
      ?.getImageData(element.width / 2, element.height / 2, 1, 1).data ?? []),
  ]);
}

test("open an existing project offline, finish and export a PNG, then reopen its source and Asset", async () => {
  const s = await launchApp();
  try {
    const { page, projectFolder } = s;
    cpSync(fixture, projectFolder, { recursive: true });
    const original = resolve(s.root, "external.png");
    const output = resolve(s.root, "offline-knight-64.png");
    const png = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 128;
      canvas.height = 128;
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("Could not draw the source fixture");
      }
      context.fillStyle = "#00ff00";
      context.fillRect(0, 0, 128, 128);
      context.fillStyle = "#800000";
      context.fillRect(32, 32, 64, 64);
      return canvas.toDataURL("image/png");
    });
    const originalBytes = Buffer.from(
      png.slice("data:image/png;base64,".length),
      "base64"
    );
    writeFileSync(original, originalBytes);

    const open = async () => {
      await s.pickPath(projectFolder);
      await activate(page.getByRole("button", { name: "Open project…" }));
      await expect(
        page.getByRole("button", { name: "Import PNG" }).first()
      ).toBeEnabled();
    };
    const library = page.getByRole("tab", { name: "Library", exact: true });
    const expectEmptyJobs = async () => {
      await page.getByRole("tab", { name: "Jobs", exact: true }).click();
      await expect(
        page
          .getByRole("navigation", { name: "Generation jobs" })
          .getByRole("button", { name: "All 0", exact: true })
      ).toBeVisible();
      await s.capture("no-ai-jobs");
      await library.click();
    };

    await open();
    await expectEmptyJobs();
    await activate(
      page.getByRole("button", { name: "Candidates 2", exact: true })
    );
    const filter = page.getByRole("textbox", { name: "Filter library" });
    await filter.fill("33333333");
    await expect(
      page.getByRole("button", { name: /^AI Candidate 33333333/u })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^Local Candidate 77777777/u })
    ).toBeHidden();
    await s.capture("existing-project-search-offline");
    await filter.clear();

    const offlineReason =
      "Offline. Generation and AI Edit require a connection.";
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page.getByLabel("Prompt", { exact: true }).fill("A tiny knight");
    await expect(
      page.getByRole("button", { name: /^Generate [1-4] candidates?$/u })
    ).toBeDisabled();
    await expect(
      page.getByText(offlineReason, { exact: true }).filter({ visible: true })
    ).toBeVisible();
    await s.capture("generation-blocked-offline");
    await library.click();

    await s.pickPath(original);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await activate(page.getByRole("button", { name: "Import and edit" }));
    const editor = page.getByRole("region", { name: "Image editor" });
    await expect(editor).toBeVisible();
    const imported = readdirSync(resolve(projectFolder, "assets")).find(
      (entry) => entry !== "knight"
    );
    if (imported === undefined) {
      throw new Error("Imported Source directory is missing");
    }
    const storedSource = resolve(
      projectFolder,
      "assets",
      imported,
      "source.png"
    );
    const sourceRecord = resolve(
      projectFolder,
      "assets",
      imported,
      "source.generation.json"
    );
    const storedRecord = readFileSync(sourceRecord);
    const hash = createHash("sha256").update(originalBytes).digest("hex");
    expect(JSON.parse(storedRecord.toString())).toMatchObject({
      kind: "import",
      sourceSha256: hash,
    });
    expect(readFileSync(storedSource)).toEqual(originalBytes);
    expect(readFileSync(original)).toEqual(originalBytes);
    renameSync(original, resolve(s.root, "moved-external.png"));
    s.note(
      `assets/${imported}/source.png matches the untouched external PNG. Its source.generation.json records the original SHA-256.`
    );
    await s.capture("external-png-imported");

    const tool = async (name: string) => {
      await editor
        .getByRole("toolbar", { name: "Editor tools" })
        .getByRole("button", { name, exact: true })
        .click();
    };
    const active = editor.locator(".editor-tool-mount:not([hidden])");
    const inspector = active.locator(".editor-inspector");
    const lineage = active.getByLabel("Lineage");
    await tool("Cutout");
    await inspector
      .getByRole("textbox", { name: "Background color (hex)" })
      .fill("00FF00");
    await activate(inspector.getByRole("button", { name: "Apply cutout" }));
    await expect(
      active.getByRole("status", { name: "Editor status" })
    ).toContainText(/Cutout applied · C-/u);
    await s.capture("chroma-cutout-applied");

    await tool("Alpha");
    await inspector.getByLabel("Alpha cutoff (0–255)").fill("64");
    await activate(inspector.getByRole("button", { name: "Apply 64" }));
    await expect(lineage).toContainText("saved");
    await s.capture("alpha-threshold-applied");

    await tool("Grid");
    await inspector
      .getByRole("group", { name: "Target size" })
      .getByRole("button", { name: "32", exact: true })
      .click();
    await activate(inspector.getByRole("button", { name: "Apply grid" }));
    await expect(lineage).toContainText("grid 32×32 · saved");
    await s.capture("grid-applied");
    await tool("Scale");
    await activate(inspector.getByRole("button", { name: "Apply 2×" }));
    await expect(lineage).toContainText("2× scale · saved");
    await s.capture("scaled-to-64");

    const back = editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" });
    const approvedTiles = page.getByRole("button", {
      name: /^All assets \d+$/u,
    });
    const selection = page.getByRole("complementary", {
      name: "Selected result",
    });
    const approve = async (
      dialogName: string,
      button: string,
      name: string
    ) => {
      await activate(editor.getByRole("button", { name: /^Approve C-/u }));
      const dialog = page.getByRole("dialog", { name: dialogName });
      await dialog.getByLabel("Asset name").fill(name);
      await activate(dialog.getByRole("button", { name: button, exact: true }));
      await expect(dialog.getByText("Approved", { exact: true })).toBeVisible();
      await s.capture(`approved-${name.toLowerCase().replaceAll(" ", "-")}`);
      await activate(
        dialog.getByRole("button", { name: "Close", exact: true }).last()
      );
    };
    await approve("Approve new Asset", "Approve new Asset", "Red Sprite");
    await activate(back);
    await activate(approvedTiles);
    await activate(page.getByRole("button", { name: "Red Sprite" }));
    await expect(
      selection.getByRole("button", { name: "AI edit…", exact: true })
    ).toBeDisabled();
    await expect(selection.getByTitle(offlineReason)).toBeVisible();
    await s.capture("ai-edit-blocked-offline");

    await activate(selection.getByRole("button", { name: "Edit locally" }));
    await activate(editor.getByRole("button", { name: "Edit locally" }));
    await tool("Variant");
    const variantCanvas = active.getByRole("img", {
      name: /pick colors to map$/u,
    });
    await expect(variantCanvas).toHaveAttribute("data-interactive", "true");
    await variantCanvas.click();
    await expect(
      active.getByRole("list", { name: "Color mappings" })
    ).toContainText("#800000");
    await active.getByRole("button", { name: /^Target color 1, /u }).click();
    const color = page.getByRole("textbox", { name: "Hex" });
    await color.fill("#000080");
    await color.press("Enter");
    await page.keyboard.press("Escape");
    await activate(
      active.getByRole("button", { name: "Save as variant Candidate" })
    );
    await expect(active.getByText("Color variant · saved")).toBeVisible();
    await s.capture("blue-color-variant-saved");

    await tool("Eraser");
    const canvas = active.getByRole("img", { name: "Eraser draft canvas" });
    await editor.getByRole("button", { name: "1:1", exact: true }).click();
    await expect(canvas).toHaveAttribute("data-interactive", "true");
    await expect
      .poll(async () => await sampleCenter(canvas))
      .toEqual([0, 0, 128, 255]);
    await inspector.getByRole("button", { name: "2 px" }).click();
    const erase = async () => {
      const bounds = await canvas.boundingBox();
      if (!bounds) {
        throw new Error("Eraser canvas is unavailable");
      }
      await canvas.click({
        position: {
          x: (33.5 * bounds.width) / 64,
          y: (33.5 * bounds.height) / 64,
        },
      });
      await expect(
        inspector.getByText("1 stroke", { exact: true })
      ).toBeVisible();
      await expect
        .poll(async () => await sampleCenter(canvas))
        .toEqual([0, 0, 0, 0]);
    };
    await erase();
    await s.capture("eraser-stroke");
    await activate(active.getByRole("button", { name: "Undo stroke" }));
    await expect
      .poll(async () => await sampleCenter(canvas))
      .toEqual([0, 0, 128, 255]);
    await s.capture("eraser-undone");
    await erase();
    await activate(
      editor.getByRole("button", { name: "Save as new Candidate" })
    );
    await expect(lineage).toContainText("saved");
    const assetName = "Blue Sprite";
    await approve("Approve new Revision", "Approve separate Asset", assetName);

    await activate(back);
    await activate(approvedTiles);
    const tile = page.getByRole("button", { name: assetName });
    await activate(tile);
    const revision = selection.getByRole("article", { name: /^Revision /u });
    await activate(
      revision.getByRole("button", { name: /^Export PNG · R1…$/u })
    );
    const receipts = page.getByRole("region", { name: "PNG export" });
    await s.saveTo(output);
    await activate(
      receipts.getByRole("button", { name: "Export PNG", exact: true })
    );
    await expect(receipts.getByText("Verified written PNG")).toBeVisible();
    await activate(receipts.getByRole("button", { name: "Open PNG at 1:1" }));
    const preview = receipts.getByRole("img", { name: "Export file preview" });
    await expect(preview).toHaveAttribute("width", "64");
    await expect(preview).toHaveAttribute("height", "64");
    const pixels = await preview.evaluate((element: HTMLCanvasElement) => [
      ...(element.getContext("2d")?.getImageData(0, 0, 64, 64).data ?? []),
    ]);
    const expected = Array.from({ length: 64 * 64 }, (_, index) => {
      const x = index % 64;
      const y = Math.floor(index / 64);
      const sprite = x >= 16 && x < 48 && y >= 16 && y < 48;
      const erased = x >= 32 && x < 34 && y >= 32 && y < 34;
      return sprite && !erased ? [0, 0, 128, 255] : [0, 0, 0, 0];
    }).flat();
    expect(pixels).toEqual(expected);
    const delivered = readFileSync(output);
    writeFileSync(test.info().outputPath("offline-knight-64.png"), delivered);
    s.note(
      "The saved 64 × 64 PNG decoded at 1:1 to the expected blue sprite, transparent background and erased 2 × 2 block. A copy is in the evidence folder."
    );
    await s.capture("offline-export-decoded");

    await activate(page.getByRole("button", { name: "Project switcher" }));
    await activate(page.getByRole("menuitem", { name: "Close Project" }));
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await open();
    await activate(approvedTiles);
    await tile.dblclick();
    const detail = page.getByRole("region", {
      name: "Asset detail",
      exact: true,
    });
    await expect(
      detail.getByRole("img", { name: "Approved Revision preview" }).first()
    ).toBeVisible();
    await activate(detail.getByRole("tab", { name: "Record", exact: true }));
    const record = detail.getByRole("tabpanel", { name: "Record" });
    await activate(
      record.getByRole("button", { name: /Original Source · preserved/u })
    );
    await expect(
      record.getByRole("img", { name: "Original Source preview" })
    ).toBeVisible();
    await expect(record.getByText(hash, { exact: true })).toBeVisible();
    await s.capture("reopened-asset-and-original-source");
    expect(readFileSync(storedSource)).toEqual(originalBytes);
    expect(readFileSync(sourceRecord)).toEqual(storedRecord);
    expect(readFileSync(output)).toEqual(delivered);
    await expectEmptyJobs();
    s.note(
      "The Source, import Record and delivered PNG stayed byte-identical after reopening. Jobs showed All 0 before and after the workflow."
    );
  } finally {
    await s.close();
  }
});
