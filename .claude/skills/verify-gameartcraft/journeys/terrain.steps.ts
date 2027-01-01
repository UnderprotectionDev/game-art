import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { inSequence } from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate } from "../harness";
import type { Session } from "../harness";

const fixtures = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures"
);

/** The first two are AI answers of the 27.03 experiment, the others are drawn
 * sample art. */
export const terrainTextures = [
  { name: "Grass", answer: "tileset-strategy/texture-grass-calm.png" },
  { name: "Dirt", answer: "tileset-strategy/texture-dirt.png" },
  { name: "Stone", answer: "terrain-art/stone.png", enlarge: 16 },
  { name: "Snow", answer: "terrain-art/snow.png", enlarge: 16 },
];

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name });
export const hash = (path: string) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");

/** A PNG drawn again: enlarged, or with its colours turned. */
export async function redraw(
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

export function approvedFiles({ projectFolder }: Session) {
  const assets = resolve(projectFolder, "assets");
  // A new project has no approved files yet.
  return (existsSync(assets) ? readdirSync(assets) : [])
    .filter((id) => id.startsWith("revision-"))
    .map((id) => resolve(assets, id, "result.png"));
}

export async function openTilesets(page: Page) {
  await page.getByRole("tab", { name: "Tilesets", exact: true }).click();
}
async function pickKind(page: Page, kind: "Texture" | "Terrain") {
  await page
    .getByRole("group", { name: "Kind of tileset" })
    .getByText(kind, { exact: true })
    .click();
}

export async function makeTextures(
  s: Session,
  textures: readonly { name: string; answer: string; enlarge?: number }[],
  firstRequest = 1
) {
  const { page } = s;
  const earlier = new Set(approvedFiles(s));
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
      s.plan(firstRequest + index, "complete", path);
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
        first = approvedFiles(s).find((file) => !earlier.has(file)) ?? "";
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
export async function buildTerrain(page: Page, upper: string, lower: string) {
  await pickKind(page, "Terrain");
  await pickTexture(page, "On top", upper);
  await pickTexture(page, "Below", lower);
  await expect(page.getByText("These two fit together")).toBeVisible();
}

export async function expectReady(page: Page) {
  await expect(page.getByText(/^Every join matches/u)).toBeVisible();
}

export const tilesetItem = (s: Session, name: string) =>
  s.page
    .getByRole("navigation", { name: "Tilesets" })
    .getByRole("button", { name: new RegExp(`^${name}`, "u") });

const platformArt = resolve(
  fixtures,
  "tileset-strategy/platform-guide-7x7.png"
);

/** Makes one platform candidate from a recorded AI sheet and approves it. */
export async function approvePlatform(s: Session, request: number) {
  s.plan(request, "complete", platformArt);
  await s.page.getByLabel("Surface").fill("Short mossy grass, hanging roots");
  await s.page.getByLabel("Inside").fill("Brown soil with small stones");
  await s.page
    .getByRole("group", { name: "Candidates" })
    .getByText("1", { exact: true })
    .click();
  await activate(button(s.page, /^Generate 1/u));
  await activate(button(s.page, /^Review C-/u));
  await expect(s.page.getByText("144 of 144")).toBeVisible();
  await expect(s.page.locator(".tilesets-stage-ground canvas")).toBeVisible();
  await s.capture("platform-seams");
  await activate(button(s.page, /^Approve C-/u));
  await activate(button(s.page, "Approve new Asset"));
  await expect(s.page.getByText("Approved set")).toBeVisible();
  await expect(s.page.locator(".tilesets-stage-ground canvas")).toBeVisible();
  await s.capture("approved-23-tiles");
}

export async function createTilesetProject(s: Session) {
  const { page } = s;
  await s.pickPath(s.projectFolder);
  await activate(button(page, "Create project"));
  await page.getByRole("textbox", { name: "Project name" }).fill("Ormanci");
  await activate(button(page, "Choose folder"));
  await activate(button(page, "Create Project"));
  await openTilesets(page);
}
