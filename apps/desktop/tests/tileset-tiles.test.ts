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

  it("keeps the approved sample ground of the 23 set", () => {
    expect(platformSets[23].sample.map((row) => row.join(" "))).toStrictEqual([
      "   1 2  1 3 3 3 3 2",
      "   4 5 6 7 8 9 10 11 12",
      "1 3 3 13  14 15  14 10 15 ",
      "16 8 8 17 3 18 19 20 21 8 22 ",
      "   16 8 8 8 12   23 2",
      "          16 12",
    ]);
  });

  it.each([
    [23, 95],
    [47, 220],
  ] as const)(
    "shows most joins of the %i set on one ground or the other",
    (size, wanted) => {
      const joins = new Set<string>();
      for (const layout of [
        platformSets[size].sample,
        platformSets[size].shuffled,
      ]) {
        for (const { tile, column, row } of placesOf(layout)) {
          const right = layout[row]?.[column + 1] ?? null;
          const below = layout[row + 1]?.[column] ?? null;
          if (right !== null) {
            joins.add(`${tile} beside ${right}`);
          }
          if (below !== null) {
            joins.add(`${tile} above ${below}`);
          }
        }
      }
      expect(joins.size).toBeGreaterThanOrEqual(wanted);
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
