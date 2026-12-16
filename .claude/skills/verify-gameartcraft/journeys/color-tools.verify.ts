import {
  copyFileSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { createPalette } from "../../../../apps/desktop/tests/art-direction-helpers";
import { inSequence } from "../../../../apps/desktop/tests/jobs-ui-helpers";
import examples from "../../../../packages/contracts/tests/fixtures/palette-remap.json" with { type: "json" };
import { activate, launchApp } from "../harness";
import type { Session } from "../harness";

const paletteFixture = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/palette-lock.png"
);
// The red potion fixture from color-variant.e2e.test.ts.
const potion = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAYAAACddGYaAAAAHElEQVR4nGNoYGD4z8nB/h9IMzCAOAeA1H8gDQBbRgfUh2QZIwAAAABJRU5ErkJggg==",
  "base64"
);
const editor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
const active = (page: Page) =>
  editor(page).locator(".editor-tool-mount:not([hidden])");
const tool = (page: Page, name: string) =>
  editor(page)
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name, exact: true });

async function createProject(s: Session, name: string) {
  const { page } = s;
  await s.pickPath(s.projectFolder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill(name);
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
}

async function importPng(s: Session, path: string) {
  const { page } = s;
  await s.pickPath(path);
  await activate(page.getByRole("button", { name: "Import PNG" }).first());
  await activate(page.getByRole("button", { name: "Import and edit" }));
  await expect(editor(page)).toBeVisible();
}

async function approve(s: Session, title: string, name: string) {
  await activate(editor(s.page).getByRole("button", { name: /^Approve C-/u }));
  const dialog = s.page.getByRole("dialog", { name: title });
  await dialog.getByLabel("Asset name").fill(name);
  await activate(dialog.getByRole("button", { name: title }));
  await expect(dialog.getByText("Approved", { exact: true })).toBeVisible();
  const id = await dialog
    .locator(".approval-receipt-asset")
    .getAttribute("title");
  if (id === null) {
    throw new Error("Missing approved Asset ID");
  }
  await s.capture(`${name.toLowerCase().replaceAll(" ", "-")}-approved`);
  await activate(
    dialog.getByRole("button", { name: "Close", exact: true }).last()
  );
  await expect(dialog).toBeHidden();
  return id;
}

function newDirectory(assets: string, previous: string[], revision = false) {
  const id = readdirSync(assets).find(
    (entry) =>
      !previous.includes(entry) && entry.startsWith("revision-") === revision
  );
  if (id === undefined) {
    throw new Error("Missing saved result");
  }
  return id;
}

async function readRgba(page: Page, path: string) {
  return await page.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = new OffscreenCanvas(image.naturalWidth, image.naturalHeight);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("PNG decode canvas unavailable");
    }
    context.drawImage(image, 0, 0);
    return [...context.getImageData(0, 0, canvas.width, canvas.height).data];
  }, readFileSync(path).toString("base64"));
}

test("palette remap previews the saved palette and applies it to a new Candidate", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    await createProject(s, "Palette remap");
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    const { name, colors } = examples.result.palette;
    await createPalette(page, name, colors);
    const palettes = readdirSync(resolve(s.projectFolder, "palettes"));
    expect(palettes).toHaveLength(1);
    s.note(`Project palette saved as palettes/${palettes[0]}.`);
    await s.capture("palette-saved");

    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await importPng(s, paletteFixture);
    const assets = resolve(s.projectFolder, "assets");
    const [source] = readdirSync(assets);
    if (source === undefined) {
      throw new Error("Missing imported Source");
    }
    const originalRecord = resolve(assets, source, "source.generation.json");
    const recordBytes = readFileSync(originalRecord);
    await tool(page, "Palette").click();
    const current = active(page);
    await current
      .getByRole("combobox", { name: "Palette" })
      .selectOption({ label: `${name} · ${colors.length} colors` });
    await current.getByRole("button", { name: "Preview remap" }).click();
    const preview = current.getByRole("img", { name: `Remapped to ${name}` });
    await expect(preview).toBeVisible();
    await current.getByRole("button", { name: "Split", exact: true }).click();
    await expect(
      current.getByRole("img", { name: /before palette$/u })
    ).toBeVisible();
    await current.getByRole("button", { name: "1:1" }).click();
    const expected = [0, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 127, 0, 0, 0, 0];
    await expect
      .poll(
        async () =>
          await preview.evaluate((canvas: HTMLCanvasElement) => [
            ...(canvas
              .getContext("2d")
              ?.getImageData(0, 0, canvas.width, canvas.height).data ?? []),
          ])
      )
      .toEqual(expected);
    expect(readdirSync(assets)).toEqual([source]);
    await s.capture("palette-before-and-preview");

    await current
      .getByRole("button", { name: "Apply remap", exact: true })
      .click();
    await expect(current.getByText(`Remap · ${name} · saved`)).toBeVisible();
    const id = newDirectory(assets, [source]);
    await expect(editor(page)).toHaveAttribute("data-result-id", id);
    const result = resolve(assets, id, "result.png");
    expect(await readRgba(page, result)).toEqual(expected);
    expect(
      JSON.parse(
        readFileSync(resolve(assets, id, "result.generation.json"), "utf-8")
      )
    ).toMatchObject({
      lineage: [source],
      local: { operation: "paletteRemap" },
    });
    expect(readFileSync(resolve(assets, source, "source.png"))).toEqual(
      readFileSync(paletteFixture)
    );
    expect(readFileSync(originalRecord)).toEqual(recordBytes);
    copyFileSync(result, test.info().outputPath("remapped.png"));
    s.note(
      `Preview left the project untouched. assets/${id}/result.png decoded to the preview RGBA, including partial and zero alpha. The paletteRemap record links to the immutable Source.`
    );
    await s.capture("palette-candidate-saved");
  } finally {
    await s.close();
  }
});

test("three red tones preview affected pixels and approve as a separate blue Asset", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const external = resolve(s.root, "red-potion.png");
    writeFileSync(external, potion);
    await createProject(s, "Potion variants");
    await importPng(s, external);
    const redAsset = await approve(s, "Approve new Asset", "Red potion");
    const assets = resolve(s.projectFolder, "assets");
    const redRevision = newDirectory(assets, [], true);
    const redRecord = resolve(assets, redRevision, "result.generation.json");
    const oldRecord = readFileSync(redRecord);
    const previous = readdirSync(assets);
    const source = previous.find((entry) => entry !== redRevision);
    if (source === undefined) {
      throw new Error("Missing red potion Source");
    }

    await editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    const allAssets = page.getByRole("button", { name: /^All assets/u });
    await allAssets.click();
    const redTile = page.getByRole("button", {
      name: "Red potion",
      exact: true,
    });
    await redTile.click();
    await page
      .getByRole("complementary", { name: "Selected result" })
      .getByRole("button", { name: "Edit locally" })
      .click();
    await tool(page, "Variant").click();
    const variant = active(page);
    const canvas = variant.getByRole("img", { name: /pick colors to map$/u });
    const mappings = variant.getByRole("list", { name: "Color mappings" });
    const colors = [
      { x: 0, y: 0, row: 1, source: "#800000", target: "#000080" },
      { x: 1, y: 1, row: 2, source: "#C00000", target: "#0000C0" },
      { x: 2, y: 1, row: 3, source: "#FF0000", target: "#0000FF" },
    ];
    await inSequence(colors, async ({ x, y, row, source: red, target }) => {
      await expect(canvas).toHaveAttribute("data-interactive", "true");
      const box = await canvas.boundingBox();
      if (box === null) {
        throw new Error("Missing color selection canvas");
      }
      await page.mouse.click(
        box.x + (box.width * (x + 0.5)) / 3,
        box.y + (box.height * (y + 0.5)) / 2
      );
      await expect(mappings.getByRole("listitem")).toHaveCount(row);
      await expect(mappings).toContainText(red);
      await variant
        .getByRole("button", {
          name: new RegExp(`^Target color ${row}, `, "u"),
        })
        .click();
      const hex = page.getByRole("textbox", { name: "Hex" });
      await hex.fill(target);
      await hex.press("Enter");
      await page.keyboard.press("Escape");
      await expect(
        variant.getByRole("button", { name: `Target color ${row}, ${target}` })
      ).toBeVisible();
    });
    await expect(
      variant.getByText("4 matching pixels recolored")
    ).toBeVisible();
    expect(readdirSync(assets)).toEqual(previous);
    await s.capture("four-matches-include-cork");

    await variant.getByRole("button", { name: "Painted area" }).click();
    await variant.getByLabel("Area y").fill("1");
    await variant.getByLabel("Area height").fill("1");
    await expect(
      variant.getByText("3 matching pixels recolored")
    ).toBeVisible();
    const preview = variant.getByRole("img", { name: "1× preview" });
    const previewPixels = async () =>
      await preview.evaluate(async (image: HTMLImageElement) => {
        await image.decode();
        const context = new OffscreenCanvas(3, 2).getContext("2d");
        if (!context) {
          throw new Error("Preview canvas unavailable");
        }
        context.drawImage(image, 0, 0);
        return [...context.getImageData(0, 0, 3, 2).data];
      });
    const originalPixels = await readRgba(page, external);
    // Canvas rounds the half-alpha blue channel when unpremultiplying.
    const expected = [
      ...originalPixels.slice(0, 12),
      0,
      0,
      128,
      255,
      0,
      0,
      191,
      128,
      0,
      0,
      255,
      255,
    ];
    await expect.poll(previewPixels).toEqual(expected);
    await s.capture("three-blue-tones-cork-preserved");

    await variant
      .getByRole("button", { name: "Save as variant Candidate" })
      .click();
    await expect(variant.getByText("Color variant · saved")).toBeVisible();
    const id = newDirectory(assets, previous);
    const result = resolve(assets, id, "result.png");
    expect(await readRgba(page, result)).toEqual(expected);
    expect(
      JSON.parse(
        readFileSync(resolve(assets, id, "result.generation.json"), "utf-8")
      )
    ).toMatchObject({
      generation: null,
      lineage: [redRevision.slice("revision-".length)],
      local: {
        operation: "colorVariant",
        parameters: {
          mask: { x: 0, y: 1, width: 3, height: 1 },
          mappings: [
            { source: [128, 0, 0], target: [0, 0, 128] },
            { source: [192, 0, 0], target: [0, 0, 192] },
            { source: [255, 0, 0], target: [0, 0, 255] },
          ],
        },
      },
    });
    await s.capture("variant-candidate-saved");

    const blueAsset = await approve(s, "Approve separate Asset", "Blue potion");
    expect(blueAsset).not.toBe(redAsset);
    const blueRevision = newDirectory(assets, previous, true);
    expect(
      JSON.parse(
        readFileSync(
          resolve(assets, blueRevision, "result.generation.json"),
          "utf-8"
        )
      )
    ).toMatchObject({
      assetId: blueAsset,
      lineage: [id],
    });
    expect(readFileSync(resolve(assets, blueRevision, "result.png"))).toEqual(
      readFileSync(result)
    );
    expect(readFileSync(resolve(assets, redRevision, "result.png"))).toEqual(
      potion
    );
    expect(readFileSync(redRecord)).toEqual(oldRecord);
    expect(readFileSync(resolve(assets, source, "source.png"))).toEqual(potion);
    expect(readFileSync(external)).toEqual(potion);
    copyFileSync(result, test.info().outputPath("blue-potion.png"));
    s.note(
      `assets/${id}/result.png matched the preview, including preserved cork and alpha. Blue Asset ${blueAsset} has its own Revision linked to the variant Candidate. Red Asset ${redAsset}, its Revision record and PNG, Source and external PNG stayed unchanged.`
    );

    await editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    await allAssets.click();
    await expect(redTile).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Blue potion", exact: true })
    ).toBeVisible();
    await s.capture("both-approved-assets");
  } finally {
    await s.close();
  }
});
