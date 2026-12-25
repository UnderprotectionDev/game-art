import { describe, expect, it } from "vitest";

import { layoutOf, mooring, MOORINGS, Tide, under } from "./festival-course";
import { Traveller } from "./festival-traveller";

const SCREENS = [
  [577, 431],
  [481, 301],
  [428, 241],
  [196, 423],
] as const;
/** Half of an island. */
const HALF = 55;

describe("the sky festival", () => {
  it("an island comes in and leaves outside the picture", () => {
    for (const [width, height] of SCREENS) {
      const layout = layoutOf(width, height);
      expect(mooring(layout, 3, 1)[0] - HALF).toBeGreaterThanOrEqual(width);
      expect(mooring(layout, 3, 4)[0] + HALF).toBeLessThanOrEqual(0);
    }
  });

  it("moored islands stay clear of the headline and of the owl", () => {
    for (const [width, height] of SCREENS) {
      const layout = layoutOf(width, height);
      const [, y] = mooring(layout, 2, 2);
      expect(y - 51).toBeGreaterThanOrEqual(layout.title[1] - 6);
    }
    for (const [width, height] of SCREENS.slice(0, 3)) {
      const layout = layoutOf(width, height);
      const [left] = mooring(layout, 2, 2);
      const [right] = mooring(layout, 3, 2);
      expect(left + HALF).toBeLessThan(width * 0.6 - 32);
      expect(right - HALF).toBeGreaterThan(width * 0.6 + 32);
    }
  });

  it("the fleet comes to rest at a mooring wherever the scroll stops", () => {
    for (let share = 0; share <= 1; share += 0.07) {
      const tide = new Tide();
      tide.move(0, 16, true);
      for (let frame = 0; frame < 1500; frame += 1) {
        tide.move(share, 16, false);
      }
      const passed = tide.passed ?? -1;
      expect(Math.abs(passed - Math.round(share * MOORINGS))).toBeLessThan(
        0.07
      );
    }
  });

  it("a traveller is only ever added or removed out of sight", () => {
    const half = 150;
    const width = 577;
    const dragon = new Traveller({
      home: [[0, 0.3]],
      speed: 24,
      half,
      depth: 0.7,
      rest: 1000,
      seed: 0.5,
    });
    let last: number | null = null;
    const changes: number[] = [];
    for (let time = 0; time < 200_000; time += 50) {
      // It is called away in the middle of a crossing and comes back later.
      const progress = time > 40_000 && time < 70_000 ? 0.5 : 0.1;
      const step = { past: 50, time, scrolled: 0, haste: 1 };
      dragon.move(width, progress, step);
      const isChange = (dragon.x === null) !== (last === null);
      const at = dragon.x ?? last;
      if (isChange && at !== null) {
        changes.push(at);
      }
      last = dragon.x;
    }
    expect(changes.length).toBeGreaterThan(4);
    // Every change happens with the whole body beyond an edge.
    expect(
      changes.filter((at) => at > -half && at < width + half - 10)
    ).toStrictEqual([]);
  });

  it("nothing large hides the headline", () => {
    const layout = layoutOf(577, 431);
    for (let x = 0; x < 577; x += 8) {
      const y = under(layout, x, [96, 46], 74);
      const isBeside = x - 96 > layout.title[0] - 20;
      expect(isBeside || y - 46 >= layout.title[1] - 1).toBeTruthy();
    }
  });
});
