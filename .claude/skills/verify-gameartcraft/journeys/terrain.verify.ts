import { readFileSync, rmSync, writeFileSync } from "node:fs";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { activate, launchApp, test } from "../harness";
import type { Session } from "../harness";
import { checkGodotTerrain } from "./godot-terrain.engine";
import {
  approvedFiles,
  buildTerrain,
  button,
  createTilesetProject,
  expectReady,
  hash,
  makeTextures,
  openTilesets,
  redraw,
  terrainTextures,
} from "./terrain.steps";

const godot = process.env.GAC_VERIFY_GODOT ?? "";
const tileSize = 64;

const isAtlas = (path: string) =>
  readFileSync(path).readUInt32BE(16) === tileSize * 8;

/** Rubs out part of the right side of tile 29. */
async function eraseTile29(page: Page) {
  await page
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name: "Eraser", exact: true })
    .click();
  const canvas = page.getByRole("img", { name: "Eraser draft canvas" });
  await expect(canvas).toHaveAttribute("data-interactive", "true");
  await page.getByRole("button", { name: "1 px", exact: true }).click();
  const box = await canvas.boundingBox();
  if (box === null) {
    throw new Error("The Eraser shows no canvas");
  }
  const scale = box.width / (tileSize * 8);
  const x = box.x + (5 * tileSize - 0.5) * scale;
  const y = box.y + (3 * tileSize + 20.5) * scale;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 12 * scale, { steps: 12 });
  await page.mouse.up();
  await activate(button(page, /^Save.*Candidate/u));
}

function checkEngine(s: Session, atlas: string, name: string) {
  if (godot === "") {
    s.note(`Godot NOT run for ${name}: GAC_VERIFY_GODOT is not set`);
    return;
  }
  checkGodotTerrain(godot, atlas, tileSize, test.info().outputPath(name));
}

test("join textures, repair an edge, and rebuild after a file changed", async () => {
  test.setTimeout(240_000);
  const s = await launchApp({ codex: "fake" });
  const { page } = s;
  page.setDefaultTimeout(8000);
  await createTilesetProject(s);
  const grass = await makeTextures(s, terrainTextures);
  expect(approvedFiles(s)).toHaveLength(4);

  // Everything from here on is made on this computer.
  await page.context().setOffline(true);
  await buildTerrain(page, "Grass", "Dirt");
  await s.capture("form");
  await activate(button(page, "Build 32 tiles"));
  await expectReady(page);
  await s.capture("built");
  await activate(button(page, "Island"));
  await s.capture("island");
  await activate(button(page, "All joins"));
  await expect(page.getByText("256 of 256").first()).toBeVisible();
  await s.capture("all-joins");
  await activate(button(page, "Path"));

  await activate(page.getByRole("button", { name: "Tile 29", exact: true }));
  await activate(button(page, "Open in Editor"));
  await eraseTile29(page);
  await activate(button(page, "Check this atlas"));
  await expect(
    page.getByText("1 tile doesn't meet its neighbor")
  ).toBeVisible();
  await expect(page.getByText(/^8 of 512 joins/u)).toBeVisible();
  await s.capture("one-break");
  await activate(button(page, "Match this edge"));
  await expect(page.getByText(/^tile 29 changed/u)).toBeVisible();
  await s.capture("edge-matched");
  await activate(button(page, "Approve atlas"));
  await activate(button(page, "Approve new Asset"));
  await expect(page.getByText("Approved atlas, up to date")).toBeVisible();
  await s.capture("approved");
  const grassDirt = approvedFiles(s).find(isAtlas) ?? "";
  checkEngine(s, grassDirt, "godot-grass-dirt");

  await activate(button(page, "Tilesets").last());
  await buildTerrain(page, "Snow", "Stone");
  await activate(button(page, "Build 32 tiles"));
  await expectReady(page);
  await activate(button(page, "Approve atlas"));
  await activate(button(page, "Approve new Asset"));
  await expect(page.getByText("Approved atlas, up to date")).toBeVisible();
  await s.capture("snow-stone");
  const snowStone =
    approvedFiles(s)
      .filter(isAtlas)
      .find((path) => path !== grassDirt) ?? "";
  checkEngine(s, snowStone, "godot-snow-stone");

  // Another program saves a different grass over the approved PNG.
  const before = hash(grassDirt);
  const changed = await redraw(page, grass, { hue: 40 });
  await s.close({ keepRoot: true });
  writeFileSync(grass, changed);

  const again = await launchApp({ codex: "offline", root: s.root });
  try {
    await again.pickPath(again.projectFolder);
    await activate(button(again.page, /Ormanci/u).first());
    await openTilesets(again.page);
    const rail = again.page.getByRole("navigation", { name: "Tilesets" });
    await expect(
      rail.getByRole("button", { name: /^Grass on dirt/u })
    ).toContainText("Out of date");
    await expect(
      rail.getByRole("button", { name: /^Snow on stone/u })
    ).toContainText("Approved");
    // The approved picture stays in the list, also for a terrain out of date.
    await expect(rail.locator(".tilesets-rail-empty")).toHaveCount(0);
    await again.capture("only-one-out-of-date");
    await activate(rail.getByRole("button", { name: /^Grass on dirt/u }));
    await expect(
      again.page.getByText("Grass changed after this atlas was made")
    ).toBeVisible();
    await expect(
      again.page.getByRole("region", { name: "Other terrain" })
    ).toContainText("Up to date");
    await expect(again.page.getByText(/^saved today/u)).toBeVisible();
    await again.capture("out-of-date");
    await activate(button(again.page, /^Tile 13$/u));
    await expect(button(again.page, /^Tile 13$/u)).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await activate(button(again.page, "Rebuild atlas"));
    await expect(button(again.page, "Approve atlas")).toBeVisible({
      timeout: 30_000,
    });
    await expect(again.page.getByText("512 of 512")).toBeVisible();
    await expect(button(again.page, /^Tile 13$/u)).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(
      again.page.getByRole("region", { name: "Before, sample ground" })
    ).toBeVisible();
    await expect(
      again.page.getByRole("region", { name: "After, sample ground" })
    ).toBeVisible();
    await again.capture("rebuilt");
    await activate(button(again.page, "Discard new atlas"));
    await activate(button(again.page, "Rebuild atlas"));
    await expect(button(again.page, "Approve atlas")).toBeVisible({
      timeout: 30_000,
    });
    expect(approvedFiles(again).filter(isAtlas)).toHaveLength(2);
    await activate(button(again.page, "Approve atlas"));
    await expect(
      again.page.getByText("Approved atlas, up to date")
    ).toBeVisible();
    await again.capture("rebuilt-approved");
    expect(hash(grassDirt)).toBe(before);
    const rebuilt = approvedFiles(again)
      .filter(isAtlas)
      .find((path) => path !== grassDirt && path !== snowStone);
    checkEngine(again, rebuilt ?? "", "godot-rebuilt");
  } finally {
    await again.close({ keepRoot: true });
    rmSync(s.root, { recursive: true, force: true });
  }
});
