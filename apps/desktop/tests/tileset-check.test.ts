import type { TilesetInspection } from "@gameartcraft/contracts";
import { describe, expect, it } from "vitest";

import { placesOf } from "../src/renderer/features/tilesets/ui/tile-layout";
import { setCheck } from "../src/renderer/features/tilesets/ui/tileset-check";
import type { TileAtlas } from "../src/renderer/features/tilesets/ui/tileset-models";

type Detail = Extract<TilesetInspection["detail"], { kind: "platform" }>;
const atlas: TileAtlas = {
  src: "data:,",
  width: 768,
  height: 192,
  tile: { width: 64, height: 64 },
  pitch: 64,
  columns: 12,
};
const complete: Detail = {
  kind: "platform",
  set: 23,
  atlas: { columns: 12, rows: 2 },
  extras: { flatTop: 0, solid: 0 },
  filled: [],
  check: { missing: [], blockedSides: [], joins: { total: 144, breaks: [] } },
};

describe("set check", () => {
  it("says which tiles can fill a wall that is missing", () => {
    expect(
      setCheck(
        {
          ...complete,
          check: {
            missing: [{ tile: 14, sources: [16, 16, 1, 1] }],
            blockedSides: [],
            joins: null,
          },
        },
        atlas
      )
    ).toMatchObject({
      state: "missing",
      missing: [
        {
          tile: 14,
          fillable: true,
          reason:
            "Walls open on the left need it. Tiles 1 and 16 each hold half of it, so this device can put it together.",
        },
      ],
    });
  });

  it("says when this device can't put a tile together", () => {
    const check = setCheck(
      {
        ...complete,
        check: {
          missing: [{ tile: 10, sources: null }],
          blockedSides: [],
          joins: null,
        },
      },
      atlas
    );
    expect(check).toMatchObject({
      missing: [
        {
          fillable: false,
          reason:
            "Solid ground. No other tile holds the parts it needs, so this device can't put it together.",
        },
      ],
    });
  });

  it("puts the second tile of a broken join on its side", () => {
    expect(
      setCheck(
        {
          ...complete,
          check: {
            missing: [],
            blockedSides: [4],
            joins: {
              total: 144,
              breaks: [
                {
                  join: { direction: "sideBySide", first: 18, second: 19 },
                  pixels: 9,
                  cells: [
                    [24, 19],
                    [25, 19],
                  ],
                },
                {
                  join: { direction: "stacked", first: 9, second: 14 },
                  pixels: 3,
                },
              ],
            },
          },
        },
        atlas
      )
    ).toStrictEqual({
      state: "breaks",
      joins: 144,
      brokenJoins: 2,
      blockedSides: [4],
      breaks: [
        { tile: 24, neighbour: 19, side: "right" },
        { tile: 25, neighbour: 19, side: "right" },
        { tile: 9, neighbour: 14, side: "below" },
      ],
    });
  });

  it("tells where the parts of a filled tile come from", () => {
    expect(
      setCheck(
        {
          ...complete,
          filled: [
            { tile: 14, sources: [16, 16, 1, 1] },
            { tile: 10, sources: [7, 13, 7, 13] },
            { tile: 11, sources: [1, 2, 3, 4] },
          ],
        },
        atlas
      )
    ).toMatchObject({
      state: "filled",
      tiles: [
        { origin: "Top half from tile 16, bottom half from tile 1" },
        { origin: "Left half from tile 7, right half from tile 13" },
        {
          origin:
            "Top left from tile 1, top right from tile 2, bottom left from tile 3, bottom right from tile 4",
        },
      ],
    });
  });

  it("keeps added thin pieces apart from tiles that were missing", () => {
    const thin = Array.from({ length: 24 }, (_, index) => ({
      tile: 24 + index,
      sources: [1, 2, 3, 4],
    }));
    const set = { ...complete, set: 47 as const };
    expect(setCheck({ ...set, filled: thin }, atlas)).toStrictEqual({
      state: "filled",
      joins: 144,
      tiles: [],
      thin: thin.map(({ tile }) => ({
        tile,
        origin:
          "Top left from tile 1, top right from tile 2, bottom left from tile 3, bottom right from tile 4",
      })),
    });
    expect(
      setCheck(
        { ...set, filled: [{ tile: 14, sources: [16, 16, 1, 1] }, ...thin] },
        atlas
      )
    ).toMatchObject({ state: "filled", tiles: [{ tile: 14 }] });
  });

  it("numbers extra flat tops and extra solid tiles after the set", () => {
    const check = setCheck(
      { ...complete, extras: { flatTop: 3, solid: 3 } },
      atlas
    );
    expect(check).toMatchObject({
      state: "extended",
      strips: [{ tiles: [3, 24, 25, 26] }, { tiles: [10, 27, 28, 29] }],
    });
    const after =
      check.state === "extended" && "layout" in check.after
        ? new Set(placesOf(check.after.layout).map(({ tile }) => tile))
        : new Set();
    expect(after).toStrictEqual(new Set([3, 24, 25, 26, 10, 27, 28, 29]));
  });
});
