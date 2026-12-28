import { createHash } from "node:crypto";
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { inSequence } from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp, test } from "../harness";
import type { Session } from "../harness";
import { checkGodotTerrain } from "./godot-terrain.engine";

const fixtures = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures"
);
const godot = process.env.GAC_VERIFY_GODOT ?? "";
const tileSize = 64;

/** The first two are AI answers of the 27.03 experiment, the others are drawn
 * sample art. */
const textures = [
  { name: "Grass", answer: "tileset-strategy/texture-grass-calm.png" },
  { name: "Dirt", answer: "tileset-strategy/texture-dirt.png" },
  { name: "Stone", answer: "terrain-art/stone.png", enlarge: 16 },
  { name: "Snow", answer: "terrain-art/snow.png", enlarge: 16 },
];

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name });
const hash = (path: string) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");

/** A PNG drawn again: enlarged, or with its colours turned. */
async function redraw(
  page: Page,
  path: string,
  change: { enlarge?: number; hue?: number }
) {
  const png = await page.evaluate(
    async ({ source, enlarge = 1, hue = 0 }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${source}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth * enlarge;
      canvas.height = image.naturalHeight * enlarge;
      const context = canvas.getContext("2d");
      if (context === null) {
        throw new Error("No canvas to draw on");
      }
      context.imageSmoothingEnabled = false;
      context.filter = `hue-rotate(${hue}deg)`;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/png").split(",")[1] ?? "";
    },
    { source: readFileSync(path).toString("base64"), ...change }
  );
  return Buffer.from(png, "base64");
}

function approvedFiles({ projectFolder }: Session) {
  const assets = resolve(projectFolder, "assets");
  return readdirSync(assets)
    .filter((id) => id.startsWith("revision-"))
    .map((id) => resolve(assets, id, "result.png"));
}

async function openTilesets(page: Page) {
  await page.getByRole("tab", { name: "Tilesets", exact: true }).click();
}
async function pickKind(page: Page, kind: "Texture" | "Terrain") {
  await page
    .getByRole("group", { name: "Kind of tileset" })
    .getByText(kind, { exact: true })
    .click();
}

/** Makes and approves the four textures, one after the other. Gives the
 * approved PNG of the first one. */
async function makeTextures(s: Session) {
  const { page } = s;
  let first = "";
  await inSequence(
    [...textures.entries()],
    async ([index, { name, answer, enlarge }]) => {
      const path = resolve(s.root, `${name}.png`);
      const source = resolve(fixtures, answer);
      writeFileSync(
        path,
        enlarge === undefined
          ? readFileSync(source)
          : await redraw(page, source, { enlarge })
      );
      s.plan(index + 1, "complete", path);
      await pickKind(page, "Texture");
      await page.getByLabel("Describe the ground").fill(name);
      await page
        .getByRole("group", { name: "Candidates" })
        .getByText("1", { exact: true })
        .click();
      await activate(button(page, /^Generate 1/u));
      await activate(button(page, /^Review C-/u));
      await activate(button(page, /^Approve prepared C-/u));
      await activate(button(page, "Approve new Asset"));
      await expect(page.getByText("Approved", { exact: true })).toHaveCount(
        index + 1
      );
      if (first === "") {
        [first = ""] = approvedFiles(s);
      }
      await activate(button(page, "New tileset"));
    }
  );
  return first;
}

async function pickTexture(page: Page, side: "On top" | "Below", name: string) {
  await page
    .getByRole("combobox", { name: new RegExp(`^${side}`, "u") })
    .click();
  await page
    .getByRole("option", { name: new RegExp(`^${name}\\b`, "u") })
    .click();
  await expect(page.getByRole("option")).toHaveCount(0);
}

/** Builds a terrain and waits for its review. */
async function buildTerrain(page: Page, upper: string, lower: string) {
  await pickKind(page, "Terrain");
  await pickTexture(page, "On top", upper);
  await pickTexture(page, "Below", lower);
  await expect(page.getByText("These two fit together")).toBeVisible();
}

async function expectReady(page: Page) {
  await expect(page.getByText(/^Every join matches/u)).toBeVisible();
}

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
  await s.pickPath(s.projectFolder);
  await activate(button(page, "Create project"));
  await page.getByRole("textbox", { name: "Project name" }).fill("Ormanci");
  await activate(button(page, "Choose folder"));
  await activate(button(page, "Create Project"));
  await openTilesets(page);
  const grass = await makeTextures(s);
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
      rail.getByRole("button", { name: /^Grass Dirt/u })
    ).toContainText("Out of date");
    await expect(
      rail.getByRole("button", { name: /^Snow Stone/u })
    ).toContainText("Approved");
    // The approved picture stays in the list, also for a terrain out of date.
    await expect(rail.locator(".tilesets-rail-empty")).toHaveCount(0);
    await again.capture("only-one-out-of-date");
    await activate(rail.getByRole("button", { name: /^Grass Dirt/u }));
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
