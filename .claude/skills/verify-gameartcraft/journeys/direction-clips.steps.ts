import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { PNG } from "pngjs";

import type { Session } from "../harness";

const cell = 64;
const scale = 8;
const hip = 46;

/** Where a pose draws a pixel of the view: the legs swing apart or lift, and
 * the body sinks onto them by `dip` rows in the wide steps. */
const poses: readonly ((
  x: number,
  y: number,
  left: boolean,
  dip: number
) => readonly [number, number])[] = [
  (x, y, left, dip) => (y < hip ? [x, y + dip] : [x + (left ? -2 : 2), y]),
  (x, y, left) => (y < hip || !left ? [x, y] : [x, y - 3]),
  (x, y, left, dip) => (y < hip ? [x, y + dip] : [x + (left ? 2 : -1), y]),
  (x, y, left) => (y < hip || left ? [x, y] : [x, y - 3]),
];

/** The four-pose sheet Codex would return for the character in one view, so
 * every direction and every pose has its own pixels.*/
export function clipSheet(view: string, path: string, dip = 1) {
  const { data, width } = PNG.sync.read(readFileSync(view));
  const side = cell * 2 * scale;
  const sheet = new PNG({ width: side, height: side });
  const draw = (from: number, left: number, top: number) => {
    for (let y = top * scale; y < (top + 1) * scale; y += 1) {
      for (let x = left * scale; x < (left + 1) * scale; x += 1) {
        data.copy(sheet.data, (y * side + x) * 4, from, from + 4);
      }
    }
  };
  for (const [index, pose] of poses.entries()) {
    // Legs first, so that the body stays in front of them.
    for (let row = cell - 1; row >= 0; row -= 1) {
      for (let column = 0; column < cell; column += 1) {
        const from = (row * width + column) * 4;
        const [x, y] = pose(column, row, column < cell / 2, dip);
        if ((data[from + 3] ?? 0) > 0 && x >= 0 && x < cell) {
          draw(from, (index % 2) * cell + x, Math.floor(index / 2) * cell + y);
        }
      }
    }
  }
  writeFileSync(path, PNG.sync.write(sheet));
  return path;
}

/** Decides what waits for review while the app is closed. */
export function decideDirections(
  { root }: Pick<Session, "root">,
  assetId: string,
  reject?: { facing: string; note: string }
) {
  execFileSync(
    "bun",
    [
      resolve(import.meta.dirname, "direction-clips.decide.ts"),
      root,
      assetId,
      ...(reject ? [reject.facing, reject.note] : []),
    ],
    { stdio: "inherit", timeout: 60_000 }
  );
}
