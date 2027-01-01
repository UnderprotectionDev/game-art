import {
  cpSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import { uiManifestSchema } from "../../../../packages/contracts/src/exports/godot-ui-kit";
import { activate, resize } from "../harness";
import type { Session } from "../harness";
import {
  activeTool,
  approve,
  editor,
  selectAsset,
  selectTool,
  sha256,
} from "./mvp-journey-helpers";

export const godot = process.env.GAC_VERIFY_GODOT ?? "";
export const art = (name: string) =>
  resolve(import.meta.dirname, "fixtures/ui-kit", `${name}.png`);
const sample = resolve(
  import.meta.dirname,
  "../../../../apps/desktop/tests/fixtures/godot-delivery"
);
const piecePictures = {
  Panel: "panel",
  Frame: "frame",
  Ready: "ready",
  Waiting: "wait",
  Unavailable: "u1",
} as const;
type Piece = keyof typeof piecePictures;

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
export const press = async (s: Session, name: string | RegExp) => {
  await activate(button(s.page, name));
};
export const heading = (s: Session, name: string) =>
  s.page.getByRole("heading", { name, exact: true });
export const ledger = (s: Session) =>
  s.page.getByRole("region", { name: "What the manifest lists" });

async function oneCandidate(s: Session) {
  const fewer = button(s.page, "Fewer candidates");
  await fewer.click();
  await fewer.click();
  await fewer.click();
}

/** Asks for the first pieces of a kit in the open project. */
export async function generateKit(
  s: Session,
  parts: readonly Piece[],
  firstRequest = 1
) {
  const { page } = s;
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await page.getByText("UI kit", { exact: true }).click();
  await page.getByLabel("Describe the look").fill("Worn brass edges.");
  await page.getByLabel("Kit name").fill("Brass UI Kit");
  await press(s, "Compact");
  for (const part of ["Panel", "Frame"] as const) {
    if (!parts.includes(part)) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One form.
      await press(s, part);
    }
  }
  await oneCandidate(s);
  for (const [index, part] of parts.entries()) {
    s.plan(firstRequest + index, "ok", art(piecePictures[part]));
  }
  await press(s, /^Generate .*Ready$/u);
}

export async function createKit(s: Session, parts: readonly Piece[]) {
  const { page } = s;
  await resize(s.app, page, [1440, 900]);
  await s.pickPath(s.projectFolder);
  await press(s, "Create project");
  await page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await press(s, "Choose folder");
  await press(s, "Create project");
  await generateKit(s, parts);
}

const approvedSchema = z.object({ revisionId: z.string(), sha256: z.string() });

export function approvedHashes(s: Session) {
  const assets = resolve(s.projectFolder, "assets");
  return readdirSync(assets)
    .filter((name) => name.startsWith("revision-"))
    .map((name) => {
      const record: unknown = JSON.parse(
        readFileSync(resolve(assets, name, "result.generation.json"), "utf-8")
      );
      const { sha256: saved } = approvedSchema.parse(record);
      expect(sha256(readFileSync(resolve(assets, name, "result.png")))).toBe(
        saved
      );
      return saved;
    });
}

/** Keeps the only candidate of the piece on screen. */
export async function keep(s: Session) {
  const keepButton = button(s.page, /^Keep C-/u);
  await expect(keepButton).toBeVisible({ timeout: 30_000 });
  const before = approvedHashes(s).length;
  await activate(keepButton);
  const dialog = s.page.getByRole("dialog", { name: "Approve new Asset" });
  await activate(
    dialog.getByRole("button", { name: "Approve new Asset", exact: true })
  );
  await expect
    .poll(() => approvedHashes(s).length, { timeout: 20_000 })
    .toBe(before + 1);
}

export async function openKit(s: Session) {
  await s.page.getByRole("tab", { name: "Library", exact: true }).click();
  const pieces = s.page.getByRole("complementary", { name: "Kit pieces" });
  const link = s.page
    .getByRole("navigation", { name: "UI kits" })
    .getByRole("button", { name: /^Brass UI Kit/u });
  // Library comes back to the manifest when the user left from there.
  const manifest = heading(s, "Asset manifest");
  await expect(pieces.or(link).or(manifest)).toBeVisible();
  if (await manifest.isVisible()) {
    await press(s, "Brass UI Kit");
  } else if (await link.isVisible()) {
    await activate(link);
  }
  await expect(pieces).toBeVisible();
}

/** From the kit in Library to a candidate of one state. */
export async function generateState(s: Session, piece: Piece, request: number) {
  s.plan(request, "ok", art(piecePictures[piece]));
  const row = s.page
    .getByRole("complementary", { name: "Kit pieces" })
    .getByRole("button", { name: new RegExp(`^${piece}`, "u") });
  // The manifest leads to the missing state itself.
  if (await row.isVisible()) {
    await activate(row);
  }
  await press(s, `Generate ${piece}`);
  await s.page.getByLabel("What changes").fill("Another face, same button.");
  // A later state starts with the kit's own number of candidates.
  await expect(button(s.page, "Generate 1 candidate")).toBeVisible();
  await press(s, "Generate 1 candidate");
  await expect(button(s.page, /^Keep C-/u)).toBeVisible({ timeout: 30_000 });
}

export async function addState(s: Session, piece: Piece, request: number) {
  await generateState(s, piece, request);
  await keep(s);
}

/** Approves a Waiting with a hole in its face, at its own size. */
export async function correctWaiting(s: Session) {
  const { page } = s;
  await page.getByRole("tab", { name: "Library", exact: true }).click();
  const back = button(page, "‹ All Assets");
  if (await back.isVisible()) {
    await activate(back);
  }
  const revision = await selectAsset(page, "Brass UI Kit · Waiting");
  await activate(
    revision.getByRole("button", { name: "Edit locally", exact: true })
  );
  await selectTool(page, "Eraser");
  const eraser = activeTool(page);
  const canvas = eraser.getByRole("img", { name: "Eraser draft canvas" });
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  if (box === null) {
    throw new Error("Missing Eraser canvas");
  }
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.3, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, y, { steps: 12 });
  await page.mouse.up();
  await activate(eraser.getByRole("button", { name: "Save as new Candidate" }));
  await expect(activeTool(page).getByLabel("Lineage")).toContainText(
    "1 stroke erased · saved"
  );
  return await approve(
    s,
    editor(page).getByRole("button", { name: /^Keep C-/u })
  );
}

export function createGame(s: Session) {
  const game = resolve(s.root, "game");
  cpSync(sample, game, { recursive: true });
  return game;
}

export async function chooseGame(s: Session, game: string) {
  await s.pickPath(game);
  await press(s, "Choose folder…");
  await press(s, "Use this project");
}

/** Records what the app asks the system to open, and opens nothing. */
export async function recordOpened(s: Session) {
  const marker = resolve(s.root, "opened.txt");
  writeFileSync(marker, "");
  await s.app.evaluate(({ shell }, markerPath) => {
    shell.openPath = async (path) => {
      process
        .getBuiltinModule("node:fs")
        .appendFileSync(markerPath, `${path}\n`);
      return await Promise.resolve("");
    };
  }, marker);
  return () =>
    readFileSync(marker, "utf-8")
      .split("\n")
      .filter((line) => line !== "");
}

/** The manifest from disk, with every path followed to its PNG. */
export function readManifest(game: string) {
  const folder = resolve(game, "gameartcraft/brass_ui_kit");
  const path = resolve(folder, "ui_manifest.json");
  const text = readFileSync(path, "utf-8");
  const manifest = uiManifestSchema.parse(JSON.parse(text));
  const files = Object.entries(manifest.pictures).map(([piece, listed]) => {
    const file = resolve(game, listed.path.replace("res://", ""));
    const bytes = readFileSync(file);
    const png = PNG.sync.read(bytes);
    expect([png.width, png.height]).toEqual([listed.width, listed.height]);
    expect(sha256(bytes)).toBe(listed.sha256);
    return {
      piece,
      ...listed,
      file,
      mtime: statSync(file).mtimeMs,
    };
  });
  return { path, text, files, names: readdirSync(folder).toSorted() };
}

/** From the manifest through the screen that shows what will change. */
export async function redeliver(
  s: Session,
  asked: string,
  confirm = asked,
  shot?: string
) {
  await press(s, asked);
  await expect(heading(s, "Deliver to Godot")).toBeVisible();
  await expect(heading(s, `${confirm}?`)).toBeVisible();
  if (shot !== undefined) {
    await s.capture(shot);
  }
  await press(s, confirm);
}
