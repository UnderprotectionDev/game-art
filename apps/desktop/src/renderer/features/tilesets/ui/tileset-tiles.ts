/* oxlint-disable no-bitwise -- A mask is a set of neighbours. */
import type { PlatformSet, TileFact, TileLayout } from "./tileset-models";

const ground = (rows: string[]): TileLayout =>
  rows.map((row) =>
    row.split(" ").map((cell) => (cell === "0" ? null : Number(cell)))
  );

const sample23 = ground([
  "0 0 0 1 2 0 1 3 3 3 3 2",
  "0 0 0 4 5 6 7 8 9 10 11 12",
  "1 3 3 13 0 14 15 0 14 10 15 0",
  "16 8 8 17 3 18 19 20 21 8 22 0",
  "0 0 0 16 8 8 8 12 0 0 23 2",
  "0 0 0 0 0 0 0 0 0 0 16 12",
]);
const shuffled23 = ground([
  "0 1 2 0 0 0 0 0 0 1 2 0",
  "1 7 5 6 3 3 3 3 20 21 17 2",
  "16 22 0 14 11 8 9 10 15 0 4 12",
  "0 23 3 18 15 0 14 10 19 3 13 0",
  "0 14 10 10 19 3 18 10 11 8 17 2",
  "0 16 8 8 8 8 8 8 12 0 16 12",
]);
const sample47 = ground([
  "29 31 35 27 0 24 0 0 0 0 24 0 1 2 0 29 31 27 0 25 0 0 26 27",
  "28 0 32 0 24 0 0 0 0 0 0 0 14 46 31 34 0 0 26 39 27 0 0 0",
  "0 0 23 2 0 0 0 26 30 0 25 0 14 15 0 0 0 24 0 32 0 0 1 2",
  "24 0 16 12 0 26 27 0 23 3 41 31 45 19 20 27 0 0 29 34 0 1 7 12",
  "0 0 0 0 24 0 0 1 18 10 15 0 14 10 15 0 25 0 32 0 29 21 12 0",
  "25 0 0 0 0 24 0 14 10 11 5 31 21 8 43 31 40 3 44 20 34 0 0 24",
  "23 2 0 24 0 0 1 7 8 12 0 0 0 0 28 0 16 47 8 22 0 25 0 0",
  "16 22 0 0 25 0 4 12 0 0 0 25 0 0 0 0 0 32 0 23 20 34 0 25",
  "0 33 30 0 33 31 34 0 29 27 0 33 6 2 0 25 0 36 31 21 22 0 1 13",
  "25 0 32 0 0 0 0 26 37 0 0 0 16 17 3 44 3 13 0 0 36 31 42 12",
  "33 31 39 27 0 24 0 0 28 0 0 24 0 16 8 8 9 15 0 26 37 0 32 0",
  "0 0 28 0 0 0 24 0 0 24 0 0 24 0 0 0 16 5 27 0 33 31 38 27",
]);
const shuffled47 = ground([
  "0 26 31 30 0 25 0 24 0 26 35 31 6 3 2 0 24 0 0 0 0 24 0 0",
  "0 0 0 36 31 39 27 0 0 0 28 0 14 10 46 27 0 1 3 2 0 0 0 25",
  "25 0 0 32 0 28 0 29 27 0 0 0 14 10 15 0 26 42 8 22 0 0 26 37",
  "23 3 3 44 2 0 0 32 0 25 0 0 14 11 5 30 0 28 0 28 0 25 0 28",
  "16 47 8 47 12 0 0 36 31 40 3 3 18 15 0 23 2 0 0 0 1 41 27 0",
  "0 28 0 32 0 24 0 32 0 16 8 8 8 43 31 45 15 0 1 3 7 12 0 25",
  "24 0 0 36 27 0 29 34 0 0 0 0 0 28 0 14 15 0 16 9 15 0 0 28",
  "0 0 1 13 0 26 37 0 0 0 0 26 30 0 26 21 22 0 0 14 19 3 2 0",
  "0 0 16 17 2 0 36 31 31 31 27 0 33 30 0 0 28 0 0 16 8 8 22 0",
  "26 30 0 4 12 0 32 0 0 0 0 0 0 32 0 24 0 26 30 0 0 0 32 0",
  "0 23 20 34 0 1 13 0 0 0 29 31 31 37 0 0 24 0 28 0 26 35 38 27",
  "0 16 12 0 0 16 5 31 27 0 28 0 0 28 0 24 0 0 0 24 0 28 0 0",
]);

// Which neighbours of a tile are ground, tile 1 first. A corner only counts
// between two ground sides. The core numbers its tiles the same way.
const sides = [
  [1, "top"],
  [2, "right"],
  [4, "bottom"],
  [8, "left"],
] as const;
const corners = [
  { bit: 16, between: 1 + 2, name: "upper right" },
  { bit: 32, between: 2 + 4, name: "lower right" },
  { bit: 64, between: 4 + 8, name: "lower left" },
  { bit: 128, between: 8 + 1, name: "upper left" },
];
const masks = [
  38, 76, 110, 23, 139, 46, 95, 155, 191, 255, 223, 137, 77, 55, 205, 19, 175,
  127, 239, 78, 27, 141, 39, 0, 4, 2, 8, 1, 6, 12, 10, 5, 3, 9, 14, 7, 13, 11,
  15, 47, 79, 31, 143, 111, 63, 207, 159,
];

const names = new Intl.ListFormat("en-GB", { type: "conjunction" });

function describeSides(mask: number) {
  const open = sides.filter(([bit]) => (mask & bit) === 0);
  const solid = sides.filter(([bit]) => (mask & bit) !== 0);
  if (open.length === 0) {
    return "Ground on every side";
  }
  if (solid.length === 0) {
    return "Open on every side";
  }
  const rest =
    solid.length === 1
      ? `the ${solid[0]?.[1]}`
      : `the other ${solid.length === 2 ? "two" : "three"} sides`;
  return `Open on the ${names.format(open.map(([, side]) => side))}, ground on ${rest}`;
}

function describeTile(mask: number) {
  if (mask === 255) {
    return "Solid ground";
  }
  const open = corners.filter(
    ({ bit, between }) => (mask & between) === between && (mask & bit) === 0
  );
  return open.length === 0
    ? describeSides(mask)
    : `${describeSides(mask)}, open at the ${names.format(open.map(({ name }) => name))} corner${open.length === 1 ? "" : "s"}`;
}

const facts: TileFact[] = masks.map((mask, index) => ({
  number: index + 1,
  description: describeTile(mask),
}));

/** The side a wall tile is open on; other tiles are not walls. */
export function openWall(tile: number) {
  const open = sides.filter(([bit]) => ((masks[tile - 1] ?? 0) & bit) === 0);
  const side = open.length === 1 ? open[0]?.[1] : undefined;
  return side === "left" || side === "right" ? side : undefined;
}

/** What every platform set of a size shares: its tiles and two grounds that
 * use all of them. */
export const platformSets: Record<23 | 47, Omit<PlatformSet, "name">> = {
  23: { tiles: facts.slice(0, 23), sample: sample23, shuffled: shuffled23 },
  47: { tiles: facts, sample: sample47, shuffled: shuffled47 },
};
