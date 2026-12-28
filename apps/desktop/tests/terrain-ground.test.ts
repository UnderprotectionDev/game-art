import { describe, expect, it } from "vitest";

import {
  allJoins,
  brokenEdges,
  brokenJoins,
  brokenSpots,
  countBroken,
  groundWith,
  spotsOf,
} from "../src/renderer/features/tilesets/ui/terrain/terrain-joins";
import {
  firstSeed,
  groundSize,
  terrainGround,
} from "../src/renderer/features/tilesets/ui/terrain/terrain-layout";
import type { GroundShape } from "../src/renderer/features/tilesets/ui/terrain/terrain-layout";
import {
  fittingScale,
  scaleSteps,
} from "../src/renderer/features/tilesets/ui/terrain/terrain-zoom";
import { oneBreak, oneFault, whole } from "./terrain-core";

const { columns, rows } = groundSize;
const shapes: GroundShape[] = ["path", "island"];
const keys = (direction: "sideBySide" | "stacked") =>
  new Set(
    allJoins(whole, direction).map(({ first, second }) => `${first}-${second}`)
  );

const sizeAt = (cell: number) => ({
  width: columns * cell,
  height: rows * cell,
});

describe("terrain grounds", () => {
  it("knows the 512 pairs that may meet", () => {
    expect(keys("sideBySide").size).toBe(256);
    expect(keys("stacked").size).toBe(256);
  });

  it.each(shapes)("only puts tiles together that may meet: %s", (shape) => {
    const across = keys("sideBySide");
    const down = keys("stacked");
    const sizes = [
      [columns, rows],
      [5, 4],
      [31, 14],
    ];
    const wrong: string[] = [];
    for (const [width, height] of sizes) {
      for (const seed of [1, 57, firstSeed, 999]) {
        const layout = terrainGround(shape, seed, width, height);
        for (const [row, cells] of layout.entries()) {
          for (const [column, tile] of cells.entries()) {
            const right = cells.at(column + 1);
            const below = layout.at(row + 1)?.[column];
            if (column + 1 < width && !across.has(`${tile}-${right}`)) {
              wrong.push(`${seed}: ${tile} beside ${right}`);
            }
            if (row + 1 < height && !down.has(`${tile}-${below}`)) {
              wrong.push(`${seed}: ${tile} above ${below}`);
            }
          }
        }
      }
    }
    expect(wrong).toStrictEqual([]);
  });

  it("gives the same ground for the same number and another for another", () => {
    for (const shape of shapes) {
      const ground = (seed: number) =>
        JSON.stringify(terrainGround(shape, seed, columns, rows));
      expect(ground(57)).toBe(ground(57));
      expect(ground(57)).not.toBe(ground(58));
    }
  });

  it("shows most of the 16 shapes on every ground", () => {
    for (const shape of shapes) {
      for (let seed = 1; seed <= 100; seed += 1) {
        const tiles = terrainGround(shape, seed, columns, rows).flat();
        const seen = new Set(tiles.map((tile) => (Number(tile) - 1) % 16));
        expect(seen.size, `${shape} ${seed}`).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it("blames one side of one tile for the joins it breaks", () => {
    const edges = brokenEdges({ joins: oneBreak, faults: oneFault });
    expect(edges).toMatchObject([{ tile: 29, side: "right" }]);
    expect(edges[0]?.joins).toHaveLength(8);
    const layout = terrainGround("path", firstSeed, columns, rows);
    expect(brokenSpots(layout, edges)).toHaveLength(3);
    expect(spotsOf(layout, 29)).toHaveLength(3);
  });

  it("counts a join once when both of its sides are wrong", () => {
    const right = [1, 2].map((second) => ({ first: 1, second, pixels: 3 }));
    const left = { first: 17, second: 2, pixels: 3 };
    const edges = brokenEdges({
      joins: {
        ...whole,
        sideBySide: { total: 256, breaks: [...right, left] },
      },
      faults: [
        { tile: 1, side: "right" },
        { tile: 2, side: "left" },
      ],
    });
    expect(edges.map(({ joins }) => joins.length)).toStrictEqual([2, 2]);
    expect(brokenJoins(edges)).toHaveLength(3);
    const spots = brokenSpots([[1, 2, 1, 1]], edges);
    expect(spots).toHaveLength(3);
    expect(countBroken(spots)).toBe(2);
  });

  it("finds a ground for every pair", () => {
    const from = { shape: "path", seed: firstSeed } as const;
    const lost = (["sideBySide", "stacked"] as const)
      .flatMap((direction) => allJoins(whole, direction))
      .filter((join) => groundWith(join, from, join.first) === undefined);
    expect(lost).toStrictEqual([]);
  });

  it("fits a ground into the stage", () => {
    const scale = fittingScale(64, { width: 1050, height: 590 }, sizeAt);
    expect(scaleSteps(64)).toContain(scale);
    expect(sizeAt(64 * scale).width).toBeLessThanOrEqual(1050);
  });
});
