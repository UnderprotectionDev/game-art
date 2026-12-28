import { describe, expect, it } from "vitest";

import { Guide } from "./meadow-guide";
import { Veil } from "./meadow-veil";
import type { Point } from "./route";

/** Windows of a large screen, two laptops and a phone. */
const WINDOWS = [
  { x: 15, y: 0, width: 577, height: 431 },
  { x: 60, y: 0, width: 481, height: 301 },
  { x: 90, y: 0, width: 428, height: 241 },
  { x: 317, y: 0, width: 196, height: 423 },
];

describe("the pencil on its own way", () => {
  it.each(WINDOWS)("opens enough of $width x $height", (view) => {
    const veil = new Veil(640, 760);
    const guide = new Guide();
    let at: Point = [430, 190];
    let time = 0;
    let isHomeOpen = Infinity;
    while (veil.share(view) < 0.65 && time < 40_000) {
      const next = guide.step(veil, view, at, 16);
      veil.stroke(at, next, 42);
      at = next;
      time += 16;
      if (veil.isOpenAt(372, 180) && veil.isOpenAt(340, 200)) {
        isHomeOpen = Math.min(isHomeOpen, time);
      }
    }
    // The wizard's surroundings come first, and nobody waits for long.
    expect(isHomeOpen).toBeLessThan(3000);
    expect(time).toBeGreaterThan(4000);
    expect(time).toBeLessThan(18_000);
  });

  it("goes on where the visitor has left something closed", () => {
    const view = { x: 15, y: 0, width: 577, height: 431 };
    const veil = new Veil(640, 760);
    for (const spot of veil.closedIn(view)) {
      if (spot[0] !== 40 || spot[1] !== 30) {
        veil.open(spot);
      }
    }
    const goal = Guide.next(veil, view, [100, 100]);
    expect(goal).toStrictEqual([324, 244]);
  });
});
