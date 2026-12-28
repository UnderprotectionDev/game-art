import type { TileLayout } from "../tileset-models";

/** The corners of a tile that the upper texture covers. A tile's number minus
 * one holds them, plus `secondForm` for the other centre of the same tile. */
const corner = { bottomRight: 1, bottomLeft: 2, topRight: 4, topLeft: 8 };
const secondForm = 16;

export type GroundShape = "path" | "island";
export const firstSeed = 214;

/** 0 to 1, always the same for the same place and seed. */
function noise(seed: number, x: number, y: number) {
  const wave = Math.sin(seed * 12.9898 + x * 78.233 + y * 37.719) * 43_758.5453;
  return wave - Math.floor(wave);
}

type Covers = (x: number, y: number) => boolean;

/** A way through the upper texture. It climbs to the right and moves by one
 * corner at most, so it never breaks off. */
function path(seed: number, columns: number, rows: number): Covers {
  const tops: number[] = [];
  let top = Math.round(rows * 0.55);
  for (let x = 0; x <= columns; x += 1) {
    const step = noise(seed, x, 0);
    if (step < 0.4) {
      top -= 1;
    } else if (step > 0.85) {
      top += 1;
    }
    top = Math.max(1, Math.min(rows - 3, top));
    tops.push(top);
  }
  return (x, y) => {
    const start = tops[x] ?? 0;
    const depth = 2 + Math.floor(noise(seed, x, 1) * 2);
    return y < start || y >= start + depth;
  };
}

/** The upper texture alone in the middle. */
function island(seed: number, columns: number, rows: number): Covers {
  return (x, y) => {
    const across = (x - columns / 2) / (columns * 0.32);
    const down = (y - rows / 2) / (rows * 0.32);
    return Math.hypot(across, down) < 0.85 + noise(seed, x, y) * 0.35;
  };
}

/** A sample ground. The same seed gives the same ground. */
export function terrainGround(
  shape: GroundShape,
  seed: number,
  columns: number,
  rows: number
): TileLayout {
  const covers = (shape === "path" ? path : island)(seed, columns, rows);
  return Array.from({ length: rows }, (_row, y) =>
    Array.from(
      { length: columns },
      (_column, x) =>
        1 +
        (covers(x, y) ? corner.topLeft : 0) +
        (covers(x + 1, y) ? corner.topRight : 0) +
        (covers(x, y + 1) ? corner.bottomLeft : 0) +
        (covers(x + 1, y + 1) ? corner.bottomRight : 0) +
        (noise(seed, x, y + 1000) < 0.5 ? 0 : secondForm)
    )
  );
}
