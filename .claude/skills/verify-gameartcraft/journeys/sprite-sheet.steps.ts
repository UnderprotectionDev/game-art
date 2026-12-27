import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { PNG } from "pngjs";
import { z } from "zod";

import { activate } from "../harness";
import type { Session } from "../harness";
import {
  opaqueBounds,
  savedClips,
  selectKnightInLibrary,
} from "./clip-editing.steps";

const revisionRecord = z.object({
  assetId: z.uuid(),
  revisionId: z.uuid(),
  number: z.number(),
  state: z.object({
    groundY: z.number(),
    frames: z.array(
      z.object({
        id: z.number(),
        pose: z.number(),
        durationMs: z.number(),
        hidden: z.boolean(),
        placement: z.object({
          pivot: z.object({ x: z.number(), y: z.number() }),
          rootOffset: z.number(),
        }),
      })
    ),
  }),
});

const sheetName = "knight_walk.png";

export function approvedRevision(project: string, number: number) {
  const clips = resolve(project, "clips");
  const approved = readdirSync(clips, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(resolve(clips, entry.name, "clip.json"))
    )
    .map((entry) =>
      revisionRecord.parse(
        JSON.parse(
          readFileSync(resolve(clips, entry.name, "clip.json"), "utf-8")
        )
      )
    )
    .filter((revision) => revision.number === number);
  expect(approved).toHaveLength(1);
  const [revision] = approved;
  if (revision === undefined) {
    throw new Error(`No approved R${number}`);
  }
  const folder = `${revision.assetId}.${revision.revisionId}`;
  return {
    ...revision,
    pictures: resolve(clips, folder),
    sheet: resolve(project, "sprite-sheets", folder, sheetName),
  };
}

export function expectedSheet(
  revision: ReturnType<typeof approvedRevision>,
  ids: readonly number[]
) {
  const { groundY, frames } = revision.state;
  const visible = frames.filter(({ hidden }) => !hidden);
  expect(visible.map(({ id }) => id)).toEqual(ids);
  const cells = visible.map(
    ({ id, pose, placement: { pivot, rootOffset } }) => {
      const picture = PNG.sync.read(
        readFileSync(resolve(revision.pictures, `pose-${pose + 1}.png`))
      );
      const bounds = opaqueBounds(picture);
      expect(bounds.count, `F${id} has a pose`).toBeGreaterThan(0);
      // Both journeys place the pivot on the bottom of each visible pose.
      expect(pivot.y).toBe(bounds.bottom + 1);
      return {
        id,
        picture,
        bounds,
        // A cell also makes room for the faintest edge pixel.
        drawn: opaqueBounds(picture, 1),
        pivot,
        rootOffset,
        x: Math.floor(picture.width / 2) - pivot.x,
        y: groundY - pivot.y - rootOffset,
      };
    }
  );
  const left = Math.min(0, ...cells.map(({ x, drawn }) => x + drawn.left));
  const top = Math.min(0, ...cells.map(({ y, drawn }) => y + drawn.top));
  const right = Math.max(
    ...cells.map(({ x, drawn, picture }) =>
      Math.max(picture.width, x + drawn.right + 1)
    )
  );
  const bottom = Math.max(
    ...cells.map(({ y, drawn, picture }) =>
      Math.max(picture.height, y + drawn.bottom + 1)
    )
  );
  return {
    cells,
    left,
    top,
    width: right - left,
    height: bottom - top,
    ground: groundY - top,
  };
}

export function verifyPng(
  path: string,
  expected: ReturnType<typeof expectedSheet>
) {
  const bytes = readFileSync(path);
  const sheet = PNG.sync.read(bytes);
  const { cells, width, height, top, left, ground } = expected;
  expect([sheet.width, sheet.height], "one row of equal cells").toEqual([
    cells.length * width,
    height,
  ]);

  for (const [
    index,
    { id, picture, bounds, x, y, pivot, rootOffset },
  ] of cells.entries()) {
    const actual = new PNG({ width, height });
    const rgba = Buffer.alloc(width * height * 4);
    for (let row = 0; row < height; row += 1) {
      const start = (row * sheet.width + index * width) * 4;
      sheet.data.copy(actual.data, row * width * 4, start, start + width * 4);
    }
    for (let row = 0; row < picture.height; row += 1) {
      for (let column = 0; column < picture.width; column += 1) {
        const from = (row * picture.width + column) * 4;
        const toX = x - left + column;
        const toY = y - top + row;
        if (toX < 0 || toX >= width || toY < 0 || toY >= height) {
          if (picture.data[from + 3] === 0) {
            continue;
          }
          throw new Error(`F${id} would clip a pose pixel at ${toX},${toY}`);
        }
        picture.data.copy(rgba, (toY * width + toX) * 4, from, from + 4);
      }
    }
    // Every stored sample is kept, clear ones too. The rest of the cell is
    // RGBA zero.
    const different = rgba.findIndex(
      (value, offset) => actual.data[offset] !== value
    );
    expect(different, `cell ${index}, F${id}: first differing RGBA byte`).toBe(
      -1
    );
    const drawn = opaqueBounds(actual);
    expect(drawn.left - bounds.left + pivot.x, `F${id} pivot column`).toBe(
      Math.floor(picture.width / 2) - left
    );
    expect(drawn.bottom + 1 + rootOffset, `F${id} ground line`).toBe(ground);
  }
  return bytes;
}

export function sheetView(s: Session) {
  return s.page.getByRole("region", { name: "Sprite sheet", exact: true });
}

export function button(within: Locator | Page, name: string) {
  return within.getByRole("button", { name, exact: true });
}

export async function assertCells(view: Locator, ids: readonly number[]) {
  const cells = view.getByRole("button", { name: /^Cell \d+, F\d+$/u });
  await expect(cells).toHaveCount(ids.length);
  for (const [index, id] of ids.entries()) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Read the cells in DOM order.
    await expect(cells.nth(index)).toHaveAccessibleName(
      `Cell ${index}, F${id}`
    );
  }
}

export async function nameCharacter(s: Session) {
  const tile = await selectKnightInLibrary(s);
  await tile.click({ button: "right" });
  await s.page.getByRole("menuitem", { name: "Rename…" }).click();
  const rename = s.page.getByRole("dialog", { name: "Rename Asset" });
  const name = rename.getByLabel("Asset name");
  await name.fill("Knight");
  await name.press("Enter");
  await expect(rename).toBeHidden();
}

export async function sheetFromJobs(s: Session) {
  const saved = await savedClips(s);
  await activate(saved.getByRole("button", { name: /^Sprite sheet of Walk/u }));
  const view = sheetView(s);
  await expect(view).toBeVisible();
  return view;
}
