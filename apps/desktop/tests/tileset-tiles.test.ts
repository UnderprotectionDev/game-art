import { describe, expect, it } from "vitest";

import { placesOf } from "../src/renderer/features/tilesets/ui/tile-layout";
import type { TileLayout } from "../src/renderer/features/tilesets/ui/tileset-models";
import { platformSets } from "../src/renderer/features/tilesets/ui/tileset-tiles";

// Ground around each tile, copied from the numbering table of the approved
// design. N=1 E=2 S=4 W=8 NE=16 SE=32 SW=64 NW=128, tile 1 first.
const masks = [
  38, 76, 110, 23, 139, 46, 95, 155, 191, 255, 223, 137, 77, 55, 205, 19, 175,
  127, 239, 78, 27, 141, 39, 0, 4, 2, 8, 1, 6, 12, 10, 5, 3, 9, 14, 7, 13, 11,
  15, 47, 79, 31, 143, 111, 63, 207, 159,
];

function maskAt(layout: TileLayout, column: number, row: number) {
  const ground = (dx: number, dy: number) =>
    (layout[row + dy]?.[column + dx] ?? null) !== null;
  const [n, e, s, w] = [
    ground(0, -1),
    ground(1, 0),
    ground(0, 1),
    ground(-1, 0),
  ];
  return [
    n,
    e,
    s,
    w,
    n && e && ground(1, -1),
    s && e && ground(1, 1),
    s && w && ground(-1, 1),
    n && w && ground(-1, -1),
  ].reduce((sum, set, bit) => sum + (set ? 2 ** bit : 0), 0);
}

describe("tiles of a platform set", () => {
  it.each([23, 47] as const)(
    "puts every tile of the %i set where its neighbours fit",
    (size) => {
      const { sample, shuffled, tiles } = platformSets[size];
      expect(tiles.map(({ number }) => number)).toStrictEqual(
        Array.from({ length: size }, (_, index) => index + 1)
      );
      for (const layout of [sample, shuffled]) {
        const places = placesOf(layout);
        expect(new Set(places.map(({ tile }) => tile)).size).toBe(size);
        for (const { tile, column, row } of places) {
          expect({
            tile,
            column,
            row,
            mask: maskAt(layout, column, row),
          }).toStrictEqual({ tile, column, row, mask: masks[tile - 1] });
        }
      }
    }
  );

  it.each([
    [1, "Open on the top and left, ground on the other two sides"],
    [
      4,
      "Open on the left, ground on the other three sides, open at the lower right corner",
    ],
    [10, "Solid ground"],
    [18, "Ground on every side, open at the upper left corner"],
    [24, "Open on every side"],
    [25, "Open on the top, right and left, ground on the bottom"],
    [
      39,
      "Ground on every side, open at the upper right, lower right, lower left and upper left corners",
    ],
  ])("describes tile %i", (number, description) => {
    expect(platformSets[47].tiles[number - 1]?.description).toBe(description);
  });
});
