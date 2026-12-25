import { describe, expect, it } from "vitest";

import type { WalkerData } from "./meadow-hamlet";
import { placeOf } from "./meadow-walker";

const miller: WalkerData = {
  u: 0,
  v: 0,
  w: 36,
  h: 40,
  frames: 8,
  ms: 100,
  foot: [18, 39],
  faces: "right",
  pace: 20,
  path: [
    [100, 200, 1000],
    [140, 200],
  ],
};

describe("the people of the hamlet", () => {
  it("rests, walks there, and turns round for the way back", () => {
    expect(placeOf(miller, 500)).toMatchObject({ x: 100, isResting: true });
    expect(placeOf(miller, 2000)).toMatchObject({ x: 120, isLeft: false });
    expect(placeOf(miller, 4000)).toMatchObject({ x: 120, isLeft: true });
    expect(placeOf(miller, 5500)).toStrictEqual(placeOf(miller, 500));
  });

  it("keeps busy on one place", () => {
    const fisher: WalkerData = { ...miller, path: [[525, 202]] };
    expect(placeOf(fisher, 700)).toMatchObject({ x: 525, y: 202, since: 700 });
  });
});
