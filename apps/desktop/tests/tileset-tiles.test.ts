import { describe, expect, it } from "vitest";

import model from "../../../packages/contracts/tests/fixtures/tile-model.json";
import {
  brokenPlace,
  placesOf,
} from "../src/renderer/features/tilesets/ui/tile-layout";
import type { JoinBreak } from "../src/renderer/features/tilesets/ui/tileset-models";
import {
  joinGround,
  platformSets,
} from "../src/renderer/features/tilesets/ui/tileset-tiles";

const sets = [23, 47] as const;
const joinsOf = (size: (typeof sets)[number]): JoinBreak[] => {
  const { sideBySide, stacked } = model.joins[size];
  return [
    ...sideBySide.map(([tile = 0, neighbour = 0]) => ({
      tile,
      neighbour,
      side: "right" as const,
    })),
    ...stacked.map(([tile = 0, neighbour = 0]) => ({
      tile,
      neighbour,
      side: "below" as const,
    })),
  ];
};

describe("tiles of a platform set", () => {
  it("is the model the core cuts and checks with", () => {
    // Both grounds use every tile, so equal grounds mean equal masks.
    const { sample23, shuffled23, sample47, shuffled47 } = model.grounds;
    expect(platformSets[23]).toMatchObject({
      sample: sample23.tiles,
      shuffled: shuffled23.tiles,
    });
    expect(platformSets[47]).toMatchObject({
      sample: sample47.tiles,
      shuffled: shuffled47.tiles,
    });
  });

  it.each(sets)("puts every tile of the %i set on both grounds", (size) => {
    const { sample, shuffled, tiles } = platformSets[size];
    const numbers = tiles.map(({ number }) => number);
    expect(numbers).toStrictEqual(
      Array.from({ length: size }, (_, index) => index + 1)
    );
    for (const layout of [sample, shuffled]) {
      expect(new Set(placesOf(layout).map(({ tile }) => tile))).toStrictEqual(
        new Set(numbers)
      );
    }
  });

  it.each([
    [23, 144],
    [47, 338],
  ] as const)(
    "gives every join of the %i set a ground of its own",
    (size, total) => {
      const joins = joinsOf(size);
      expect(joins).toHaveLength(total);
      for (const join of joins) {
        const layout = joinGround(join, size);
        expect({ join, place: brokenPlace(layout, join) }).not.toStrictEqual({
          join,
          place: undefined,
        });
        for (const { tile } of placesOf(layout)) {
          expect(tile).toBeGreaterThan(0);
          expect(tile).toBeLessThanOrEqual(size);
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
