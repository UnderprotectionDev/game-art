import { describe, expect, it } from "vitest";

import { SPOT } from "./harbour-layout";
import {
  LOADED,
  maySail,
  newRun,
  PACKED,
  SECOND,
  stepAt,
  workerAt,
} from "./harbour-run";

const order = { format: "PNG", revision: 0, from: null } as const;
const idle = { isPlayed: false, isOver: true, isPhone: false };

describe("a crate on the pier", () => {
  it("is filled, stamped, carried and lifted, in this order", () => {
    const stages: string[] = [];
    for (let age = -100; age <= LOADED; age += 10) {
      const { stage } = stepAt(age);
      if (stages.at(-1) !== stage) {
        stages.push(stage);
      }
    }
    expect(stages).toStrictEqual([
      "waiting",
      "open",
      "fill",
      "shut",
      "stamp",
      "carry",
      "lift",
      "swing",
      "drop",
      "aboard",
    ]);
  });

  it("each docker ends where the other one began, without a leap", () => {
    for (const index of [0, 1]) {
      const other = 1 - index;
      expect(workerAt(LOADED, index).x).toBe(workerAt(-1000, other).x);
      let last = workerAt(-1000, index).x;
      for (let age = -1000; age < LOADED; age += 16) {
        const { x } = workerAt(age, index);
        expect(Math.abs(x - last)).toBeLessThan(4);
        last = x;
      }
    }
    // The second crate only opens once the first one has left its place.
    expect(workerAt(SECOND, 0).x).toBeGreaterThan(SPOT.crate);
  });
});

describe("a ship casts off", () => {
  it("only with both crates on board", () => {
    const run = { ...newRun({ ...order, isOrdered: true }), age: LOADED - 1 };
    expect(maySail(run, idle)).toBeFalsy();
    expect(maySail({ ...run, age: LOADED }, idle)).toBeTruthy();
    const packed = { ...run, age: PACKED };
    expect(maySail(packed, { ...idle, isPhone: true })).toBeTruthy();
    expect(maySail({ ...run, age: LOADED, sailing: 5 }, idle)).toBeFalsy();
  });

  it("never into a game somebody plays, unless it was ordered", () => {
    const run = { ...newRun({ ...order, isOrdered: false }), age: LOADED };
    expect(maySail(run, idle)).toBeTruthy();
    expect(maySail(run, { ...idle, isPlayed: true })).toBeFalsy();
    expect(maySail(run, { ...idle, isOver: false })).toBeFalsy();
    const ordered = { ...run, isOrdered: true };
    expect(maySail(ordered, { ...idle, isPlayed: true })).toBeTruthy();
  });

  it("the next one comes after the goodbye, an order comes at once", () => {
    expect(newRun({ ...order, isOrdered: false }).shipAge).toBeLessThan(0);
    expect(newRun({ ...order, isOrdered: true }).shipAge).toBe(0);
  });
});
