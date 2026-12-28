/* oxlint-disable no-bitwise -- A mask is a set of neighbours. */
import type { PlatformSet, TileFact, TileLayout } from "./tileset-models";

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

/** Draws a level with `#` as ground. Each place gets the tile its neighbours
 * ask for, so a level can't hold a tile that does not fit. */
function ground(rows: readonly string[]): TileLayout {
  const solid = (column: number, row: number) =>
    rows[row]?.charAt(column) === "#";
  const near = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ] as const;
  return rows.map((cells, row) =>
    Array.from(cells, (_, column) => {
      if (!solid(column, row)) {
        return null;
      }
      let mask = 0;
      for (const [index, [x, y]] of near.entries()) {
        const between = corners[index - sides.length]?.between ?? 0;
        if (solid(column + x, row + y) && (mask & between) === between) {
          mask |= 1 << index;
        }
      }
      return masks.indexOf(mask) + 1;
    })
  );
}

const sample23 = ground([
  "...##.######",
  "...#########",
  "####.##.###.",
  "###########.",
  "...#####..##",
  "..........##",
]);
/** The upper left corner of the sample hills, for a small picture of a set. */
export const coverGround: TileLayout = sample23
  .slice(0, 3)
  .map((row) => row.slice(1, 4));
// The second ground of each size shows many of the joins the first one lacks.
const shuffled23 = ground([
  "..##.##...##",
  "#########.##",
  "##.##..####.",
  "##.##.######",
  ".###########",
  ".###.####.##",
]);
const sample47 = ground([
  "#.######...#..#.........",
  "####.##....#.######....#",
  "###...#.#......#.#...###",
  "##.............#...#..##",
  "##..#.....#....##.#####.",
  "#######.#####.##...###..",
  "##..#.#####....##...#...",
  "##..#...####..####..##..",
  "###.#..###....#.#..#####",
  ".####...#............###",
  "######.####...######..##",
  "####################.###",
]);
const shuffled47 = ground([
  "..##.#.#........######.#",
  "..#######.#.##..###.####",
  ".##..##.#.#......#...##.",
  "..#..#..####....##....##",
  ".##.#####.##....#.....##",
  "..####.....#...#####.###",
  "#..#####..###....#...##.",
  "..#####..####...###.####",
  "...#.###..##.....#...##.",
  "#.....#............#..##",
  "##...####..#..#########.",
  "########################",
]);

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
