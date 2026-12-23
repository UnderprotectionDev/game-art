import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import { PNG } from "pngjs";

import { activate } from "../harness";
import type { Session } from "../harness";
import {
  activeTool,
  approve,
  assetPath,
  editPrompt,
  editor,
  exportPng,
  inspector,
  knight,
  library,
  requests,
  selectAsset,
  selectTool,
  sha256,
  sources,
  tile,
} from "./mvp-journey-helpers";

async function reopenProject(s: Session) {
  const { page } = s;
  await activate(page.getByRole("button", { name: "Project switcher" }));
  await activate(page.getByRole("menuitem", { name: "Close Project" }));
  await expect(
    page.getByRole("heading", { name: "Game Art Craft" })
  ).toBeVisible();
  await s.pickPath(s.projectFolder);
  await activate(page.getByRole("button", { name: "Open project…" }));
  await expect(page.getByText("Writable", { exact: true })).toBeVisible();
}

export async function findKnight(s: Session) {
  const { page } = s;
  const knightTile = tile(page, `${knight} R2`);
  const detail = page.getByRole("region", {
    name: "Asset detail",
    exact: true,
  });
  await selectAsset(page, `${knight} R2`);
  await knightTile.dblclick();
  await activate(detail.getByRole("button", { name: "Edit tags" }));
  const tags = page.getByRole("dialog", {
    name: "Edit Asset tags",
    includeHidden: true,
  });
  await tags.getByRole("textbox", { name: "New tag" }).fill("Characters");
  await activate(tags.getByRole("button", { name: "Save tags" }));
  await expect(
    detail.getByRole("region", { name: "Asset tags" }).getByText("Characters")
  ).toBeVisible();
  await expect(tags).toHaveCount(0);

  await reopenProject(s);
  await activate(page.getByRole("button", { name: /^All assets \d+$/u }));
  const search = page.getByRole("textbox", { name: "Filter library" });
  await search.fill("unrelated dragon");
  await expect(knightTile).toBeHidden();
  await search.fill(knight);
  await activate(
    page
      .getByRole("navigation", { name: "Shelves" })
      .getByRole("button", { name: "Characters 1" })
  );
  await expect(knightTile).toBeVisible();
  await knightTile.dblclick();
  await activate(detail.getByRole("tab", { name: "Record", exact: true }));
  const record = detail.getByRole("tabpanel", { name: "Record" });
  await record.getByText("Show full prompt").click();
  await expect(record.getByText(editPrompt, { exact: true })).toBeVisible();
  await expect(
    record.getByRole("table", { name: "Generation settings" })
  ).toBeVisible();
  await activate(
    record.getByRole("button", { name: /Original Source · preserved/u })
  );
  await expect(
    record.getByRole("img", { name: "Original Source preview" })
  ).toBeVisible();
  await s.capture("reopened-knight-tag-filter-and-record");
}

function potionSource() {
  const image = new PNG({ width: 128, height: 128 });
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const i = (y * 128 + x) * 4;
      if (x >= 56 && x < 72 && y >= 16 && y < 32) {
        image.data.set([170, 110, 51, 255], i);
      } else if (x >= 32 && x < 96 && y >= 32 && y < 96) {
        let shade = 128;
        if (x < 48) {
          shade = 192;
        }
        if (x >= 80) {
          shade = 255;
        }
        image.data.set([shade, 0, 0, 255], i);
      } else {
        image.data.set([0, 255, 0, 255], i);
      }
    }
  }
  return PNG.sync.write(image);
}

function expectedBluePotion(red: Buffer) {
  const blue = Buffer.from(red);
  const shades = new Set<number>();
  let cork = 0;
  for (let i = 0; i < red.length; i += 4) {
    if (red[i + 3] === 0) {
      continue;
    }
    if (red[i + 1] === 110) {
      expect([...red.subarray(i, i + 4)]).toEqual([170, 110, 51, 255]);
      cork += 1;
      continue;
    }
    const shade = red.readUInt8(i);
    shades.add(shade);
    blue[i] = 0;
    blue[i + 2] = shade;
  }
  expect(cork).toBeGreaterThan(0);
  expect(shades).toEqual(new Set([128, 192, 255]));
  for (const y of [32, 33]) {
    for (const x of [32, 33]) {
      blue[(y * 64 + x) * 4 + 3] = 0;
    }
  }
  return blue;
}

export async function offlineImport(s: Session) {
  const { page } = s;
  const requestCount = requests(s);
  await page.context().setOffline(true);
  await reopenProject(s);
  const revision = await selectAsset(page, `${knight} R2`);
  const search = page.getByRole("textbox", { name: "Filter library" });
  await search.fill(knight);
  await expect(tile(page, `${knight} R2`)).toBeVisible();
  await search.clear();
  const reason = "Offline. Generation and AI Edit require a connection.";
  await expect(
    revision.getByRole("button", { name: "AI edit…", exact: true })
  ).toBeDisabled();
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await page
    .getByLabel("Prompt", { exact: true })
    .fill("An unavailable generation");
  await expect(
    page.getByRole("button", { name: /^Generate [1-4] candidates?$/u })
  ).toBeDisabled();
  await expect(
    page.getByText(reason, { exact: true }).filter({ visible: true })
  ).toBeVisible();
  await s.capture("generate-and-ai-edit-disabled-offline");
  await library(page).click();

  const externalBytes = potionSource();
  const sourcePath = resolve(s.root, "external-sprite.png");
  writeFileSync(sourcePath, externalBytes);
  await s.pickPath(sourcePath);
  await activate(page.getByRole("button", { name: "Import PNG" }).first());
  await activate(page.getByRole("button", { name: "Import and edit" }));
  await expect(editor(page)).toBeVisible();
  const imported = sources(s).find(({ png }) => png.equals(externalBytes));
  if (imported === undefined) {
    throw new Error("Missing imported Source and sidecar");
  }
  expect(JSON.parse(imported.record.toString())).toMatchObject({
    kind: "import",
    sourceSha256: sha256(externalBytes),
  });

  await selectTool(page, "Cutout");
  await inspector(page)
    .getByRole("textbox", { name: "Background color (hex)" })
    .fill("00FF00");
  await activate(inspector(page).getByRole("button", { name: "Apply cutout" }));
  await expect(
    activeTool(page).getByRole("status", { name: "Editor status" })
  ).toContainText(/Cutout applied · C-/u);
  await selectTool(page, "Alpha");
  await inspector(page).getByLabel("Alpha cutoff (0–255)").fill("64");
  await activate(inspector(page).getByRole("button", { name: "Apply 64" }));
  await expect(activeTool(page).getByLabel("Lineage")).toContainText("saved");
  await selectTool(page, "Grid");
  await inspector(page)
    .getByRole("group", { name: "Target size" })
    .getByRole("button", { name: "32", exact: true })
    .click();
  await activate(inspector(page).getByRole("button", { name: "Apply grid" }));
  await expect(activeTool(page).getByLabel("Lineage")).toContainText(
    "grid 32×32 · saved"
  );
  await selectTool(page, "Scale");
  await activate(inspector(page).getByRole("button", { name: "Apply 2×" }));
  await expect(activeTool(page).getByLabel("Lineage")).toContainText(
    "2× scale · saved"
  );
  const editorApproval = editor(page).getByRole("button", {
    name: /^Keep C-/u,
  });
  const red = await approve(s, editorApproval, "Red Potion");
  await activate(
    editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library", exact: true })
  );
  const redPng = await exportPng(
    s,
    await selectAsset(page, "Red Potion"),
    "red-potion.png",
    64,
    64
  );
  const redRevision = await selectAsset(page, "Red Potion");
  await activate(
    redRevision.getByRole("button", { name: "Edit locally", exact: true })
  );
  await activate(
    editor(page).getByRole("button", { name: "Edit locally", exact: true })
  );
  await selectTool(page, "Variant");
  const variant = activeTool(page);
  const compare = variant.getByRole("group", { name: "Compare" });
  await activate(compare.getByRole("button", { name: "Before", exact: true }));
  const swatch = variant
    .getByRole("region", { name: "Before image" })
    .getByRole("img", { name: /pick colors to map$/u });
  const mappings = variant.getByRole("list", { name: "Color mappings" });
  const mapShade = async (x: number, row: number, target: string) => {
    await expect(swatch).toHaveAttribute("data-interactive", "true");
    const box = await swatch.boundingBox();
    if (!box) {
      throw new Error("Missing potion preview");
    }
    await swatch.click({
      position: { x: (box.width * (x + 0.5)) / 64, y: box.height / 2 },
    });
    await expect(mappings.getByRole("listitem")).toHaveCount(row);
    await activate(
      variant.getByRole("button", {
        name: new RegExp(`^Target color ${row}, `, "u"),
      })
    );
    const color = page.getByRole("textbox", { name: "Hex" });
    await color.fill(target);
    await color.press("Enter");
    await page.keyboard.press("Escape");
    await expect(
      variant.getByRole("button", {
        name: `Target color ${row}, ${target.toUpperCase()}`,
      })
    ).toBeVisible();
  };
  await mapShade(32, 1, "#000080");
  await mapShade(20, 2, "#0000c0");
  await mapShade(44, 3, "#0000ff");
  await activate(compare.getByRole("button", { name: "After", exact: true }));
  await expect(
    variant.getByRole("img", {
      name: "Color variant preview · pick colors to map",
    })
  ).toHaveAttribute("data-interactive", "true");
  await s.capture("three-potion-shades-preview");
  await activate(
    activeTool(page).getByRole("button", { name: "Save as variant Candidate" })
  );
  await expect(
    activeTool(page).getByText("Color variant · saved")
  ).toBeVisible();

  await selectTool(page, "Eraser");
  await editor(page).getByRole("button", { name: "1:1", exact: true }).click();
  const canvas = activeTool(page).getByRole("img", {
    name: "Eraser draft canvas",
  });
  const center = async () =>
    await canvas.evaluate((element: HTMLCanvasElement) => [
      ...(element.getContext("2d")?.getImageData(32, 32, 1, 1).data ?? []),
    ]);
  await expect.poll(center).toEqual([0, 0, 128, 255]);
  await inspector(page).getByRole("button", { name: "2 px" }).click();
  const erase = async () => {
    const bounds = await canvas.boundingBox();
    if (bounds === null) {
      throw new Error("Missing 1:1 eraser canvas");
    }
    await canvas.click({
      position: {
        x: (bounds.width * 33.5) / 64,
        y: (bounds.height * 33.5) / 64,
      },
    });
    await expect.poll(center).toEqual([0, 0, 0, 0]);
  };
  await erase();
  await activate(activeTool(page).getByRole("button", { name: "Undo stroke" }));
  await expect.poll(center).toEqual([0, 0, 128, 255]);
  await erase();
  await activate(
    editor(page).getByRole("button", { name: "Save as new Candidate" })
  );
  await expect(activeTool(page).getByLabel("Lineage")).toContainText("saved");
  const blue = await approve(
    s,
    editorApproval,
    "Blue Potion",
    "Approve new Revision",
    "Approve separate Asset"
  );
  expect(blue.assetId).not.toBe(red.assetId);
  expect(readFileSync(red.path)).toEqual(red.bytes);
  expect(readFileSync(red.recordPath)).toEqual(red.record);
  await activate(
    editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library", exact: true })
  );
  const delivery = await exportPng(
    s,
    await selectAsset(page, "Blue Potion"),
    "blue-potion.png",
    64,
    64
  );
  expect(readFileSync(redPng.path)).toEqual(redPng.bytes);
  expect(delivery.png.data.equals(expectedBluePotion(redPng.png.data))).toBe(
    true
  );
  await reopenProject(s);
  await selectAsset(page, "Blue Potion");
  await expect(
    page
      .getByRole("complementary", { name: "Selected result" })
      .getByRole("img", { name: "Approved Revision preview" })
  ).toBeVisible();
  expect(readFileSync(sourcePath)).toEqual(externalBytes);
  expect(readFileSync(assetPath(s, imported.id, "source.png"))).toEqual(
    externalBytes
  );
  expect(
    readFileSync(assetPath(s, imported.id, "source.generation.json"))
  ).toEqual(imported.record);
  expect(requests(s)).toBe(requestCount);
  await page.getByRole("tab", { name: "Jobs", exact: true }).click();
  await expect(
    page
      .getByRole("navigation", { name: "Generation jobs" })
      .getByRole("button", { name: "All 4", exact: true })
  ).toBeVisible();
  s.note(
    "With renderer networking disabled, the same project was reopened and an external PNG went through cutout, threshold, grid, scaling, recolor, eraser and undo. The exported RGBA matched the expected three-tone potion and preserved cork pixel for pixel. The external PNG and saved Source stayed identical and the provider and job counts stayed fixed."
  );
}
