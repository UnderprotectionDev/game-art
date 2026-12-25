import { describe, expect, it } from "vitest";

import { Fair } from "./village-fair";
import {
  HOUSES,
  KERB,
  LAMPS,
  LENGTH,
  leftOf,
  middleOf,
  POT,
  SHEET,
  STREET,
  WIZARD,
  wrap,
} from "./village-place";

describe("the street of the last evening", () => {
  it("never shows the same house twice on one screen", () => {
    const widest = Math.max(...STREET.map(({ house }) => HOUSES[house].w));
    // A very wide screen, and everything a drag can bring in.
    expect(LENGTH).toBeGreaterThan(3440 / 4 + widest - 30);
    const edges = STREET.map(({ house, x }) => [x, x + HOUSES[house].w]);
    for (const [index, [, right = 0]] of edges.entries()) {
      const next = edges[index + 1]?.[0] ?? (edges[0]?.[0] ?? 0) + LENGTH;
      expect(next).toBeGreaterThanOrEqual(right);
    }
  });

  it("keeps every light on the drawing of its own house", () => {
    for (const { house, box } of LAMPS) {
      const [x, y, w, h] = box;
      const { u, w: wide, h: tall } = HOUSES[house];
      expect(x).toBeGreaterThanOrEqual(u);
      expect(x + w).toBeLessThanOrEqual(u + wide);
      expect(y).toBeGreaterThanOrEqual(SHEET - tall);
      expect(y + h).toBeLessThan(SHEET);
    }
  });

  it("shows the potion shop, the wizard and the pot on a phone", () => {
    const width = 390 / 2;
    const left = middleOf(width) - width / 2;
    const door = leftOf("potion") + 60;
    expect(door - 20).toBeGreaterThan(left);
    expect(WIZARD).toBeGreaterThan(left);
    expect(POT + 24).toBeLessThan(left + width);
  });

  it("finds what was clicked, also where the street repeats", () => {
    const fair = new Fair();
    expect(fair.at(POT, KERB - 10)).toStrictEqual({ what: "pot" });
    expect(fair.at(WIZARD, -50)).toStrictEqual({ what: "wizard" });
    const clock = leftOf("clock") + 42;
    expect(fair.at(clock, -90)).toStrictEqual({
      what: "house",
      house: "clock",
    });
    expect(fair.at(wrap(clock + LENGTH), -90)).toStrictEqual({
      what: "house",
      house: "clock",
    });
    expect(fair.at(clock, -200)).toBeNull();
  });
});
