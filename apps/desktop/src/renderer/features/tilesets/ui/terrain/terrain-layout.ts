import { TERRAIN_TILES } from "@gameartcraft/contracts";

import type { TileLayout } from "../tileset-models";

/** The corners of a tile that the upper texture covers. A tile's number minus
 * one holds them, plus `secondForm` for the other centre of the same tile. */
export const corner = {
  bottomRight: 1,
  bottomLeft: 2,
  topRight: 4,
  topLeft: 8,
};
export const secondForm = 16;
export const everyTile = Array.from(
  { length: TERRAIN_TILES },
  (_, index) => index + 1
);

export type GroundShape = "path" | "island";
export const firstSeed = 214;
/** The ground of the review. A larger one mirrors it. */
export const groundSize = { columns: 23, rows: 10 };

/** The first path is drawn by hand, so every review starts at a ground that
 * is known to show most tiles. */
const firstPath = `
32 16 32 32 16 32 16 32 16 16 32 16 32 32 16 16 16 16 32 27  1  1  6
16 32 16 16 16 16 32 16 16 16 32 32 16 31 13 29 13 13 13 25  1  1  6
16 16 16 16 16 32 32 16 16 16 15 29 13 25  1  1  2  3  1  1 17  1  6
32 16 16 16 16 32 16 16 32 31 25 17  1  2  3 17  6 12  3  1  2 20  8
30 16 32 32 16 16 16 15 13  9  1 18 20 24 27 17  5 13 25  1  5 14 16
 5 29 13 14 31 13 13 25 17 18 20 24 16 16 12 19  1  1  1  1 17 21 13
19 17  1 21 25  1  1  2 20 24 16 16 16 16 16 12  4  4  4 20 20 19 17
12  4  3  1 17  1  2 24 16 16 32 32 32 16 16 32 32 32 16 16 16 12  4
16 16 28 20 20 19  6 32 16 16 32 16 16 16 32 16 16 32 32 16 16 16 16
16 16 32 16 16 11  6 16 16 16 32 16 32 16 32 32 16 16 16 16 16 32 16`
  .trim()
  .split("\n")
  .map((row) => row.trim().split(/\s+/u).map(Number));

/** 0 to 1, always the same for the same place and seed. */
function noise(seed: number, x: number, y: number) {
  const wave = Math.sin(seed * 12.9898 + x * 78.233 + y * 37.719) * 43_758.5453;
  return wave - Math.floor(wave);
}

type Covers = (x: number, y: number) => boolean;

/** Turns some corners around: rarely far away from the edge between the two
 * textures, where a turned corner is a small patch. */
const patch = (seed: number, x: number, y: number) =>
  noise(seed + 0.5, x, y) < 0.04;

/** A way through the upper texture with uneven sides. Its middle moves by less
 * than one corner at a time and always stays open, so it never breaks off. */
function path(seed: number, columns: number, rows: number): Covers {
  const swing = rows * 0.24;
  const half = Math.max(0.6, rows * 0.13);
  const phase = noise(seed, 0, 0) * 2 * Math.PI;
  const bend = Math.min(0.5, 0.8 / swing, 9 / Math.max(1, columns));
  return (x, y) => {
    const middle = rows / 2 + swing * Math.sin(x * bend + phase);
    const away = Math.abs(y - middle);
    if (away <= 1) {
      return false;
    }
    const far = away > half + 2;
    return far
      ? !patch(seed, x, y)
      : away > half + (noise(seed, x, y) - 0.3) * 2;
  };
}

/** The upper texture alone in the middle, with small pieces around it. */
function island(seed: number, columns: number, rows: number): Covers {
  return (x, y) => {
    const across = (x - columns / 2) / (columns * 0.36);
    const down = (y - rows / 2) / (rows * 0.36);
    const away = Math.hypot(across, down);
    const onRim = x <= 0 || y <= 0 || x >= columns || y >= rows;
    return away > 1.25
      ? !onRim && patch(seed, x, y)
      : away < 0.75 + noise(seed, x, y) * 0.45;
  };
}

const drawnPath: Covers = (x, y) => {
  const column = Math.min(x, groundSize.columns - 1);
  const row = Math.min(y, groundSize.rows - 1);
  const bit =
    (y > row ? corner.bottomLeft : corner.topLeft) / (x > column ? 2 : 1);
  return Math.floor(((firstPath[row]?.[column] ?? 1) - 1) / bit) % 2 === 1;
};

/** Counts up to `size` and back down again. */
function folded(at: number, size: number) {
  const step = at % (2 * size);
  return step > size ? 2 * size - step : step;
}

/** A sample ground. The same seed gives the same ground. */
export function terrainGround(
  shape: GroundShape,
  seed: number,
  columns: number,
  rows: number
): TileLayout {
  const drawn =
    shape === "path" &&
    seed === firstSeed &&
    columns >= groundSize.columns &&
    rows >= groundSize.rows;
  const width = Math.min(columns, groundSize.columns);
  const height = Math.min(rows, groundSize.rows);
  const part = drawn
    ? drawnPath
    : (shape === "path" ? path : island)(seed, width, height);
  const covers: Covers = (x, y) => part(folded(x, width), folded(y, height));
  const second = (x: number, y: number) => {
    const known = drawn ? firstPath[y]?.[x] : undefined;
    return known === undefined
      ? noise(seed, x, y + 1000) >= 0.5
      : known > secondForm;
  };
  return Array.from({ length: rows }, (_row, y) =>
    Array.from(
      { length: columns },
      (_column, x) =>
        1 +
        (covers(x, y) ? corner.topLeft : 0) +
        (covers(x + 1, y) ? corner.topRight : 0) +
        (covers(x, y + 1) ? corner.bottomLeft : 0) +
        (covers(x + 1, y + 1) ? corner.bottomRight : 0) +
        (second(x, y) ? secondForm : 0)
    )
  );
}
