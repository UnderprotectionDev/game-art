import type { TileLayout } from "../tileset-models";

/** The left part of the ground in the design: land, a path and an islet. */
const drawn: TileLayout = [
  [16, 16, 32, 16, 32, 32, 16, 16, 16, 16, 32, 27, 1, 1, 6],
  [16, 16, 32, 32, 16, 31, 13, 29, 13, 13, 13, 25, 1, 1, 6],
  [16, 16, 15, 29, 13, 25, 1, 1, 2, 3, 1, 1, 17, 1, 6],
  [32, 31, 25, 17, 1, 2, 3, 17, 6, 12, 3, 1, 2, 20, 8],
  [13, 9, 1, 18, 20, 24, 27, 17, 5, 13, 25, 1, 5, 14, 16],
  [17, 18, 20, 24, 16, 16, 12, 19, 1, 1, 1, 1, 17, 21, 13],
  [20, 24, 16, 16, 16, 16, 16, 12, 4, 4, 4, 20, 20, 19, 17],
  [16, 16, 32, 32, 32, 16, 16, 32, 32, 32, 16, 16, 16, 12, 4],
  [16, 16, 32, 16, 16, 16, 32, 16, 16, 32, 32, 16, 16, 16, 16],
];

/** The tile whose corners are the same ones seen in a mirror. */
function mirrored(tile: number | null) {
  if (tile === null) {
    return null;
  }
  const form = tile > 16 ? 16 : 0;
  const corners = tile - 1 - form;
  const bottom = corners % 4;
  const top = (corners - bottom) / 4;
  const swap = [0, 2, 1, 3];
  return 1 + form + (swap[top] ?? 0) * 4 + (swap[bottom] ?? 0);
}

/** Goes on to the right in mirror images, so it fills a wide window and every
 * tile still fits its neighbour. */
export const previewGround: TileLayout = drawn.map((row) => {
  const pair = [...row, ...row.toReversed().map(mirrored)];
  return [...pair, ...pair];
});

export const exampleGrounds = [
  {
    label: "Paths",
    layout: [
      [29, 29, 14, 16, 32],
      [1, 1, 21, 13, 29],
      [4, 4, 4, 4, 4],
    ],
  },
  {
    label: "Bare patches",
    layout: [
      [32, 31, 13, 14, 32],
      [16, 11, 17, 6, 32],
      [16, 12, 4, 8, 16],
    ],
  },
  {
    label: "Islands",
    layout: [
      [17, 18, 4, 3, 17],
      [1, 6, 32, 11, 17],
      [1, 5, 13, 9, 1],
    ],
  },
] as const satisfies readonly { label: string; layout: TileLayout }[];
