import { describe, expect, it } from "vitest";

import { fillFault } from "../src/renderer/features/ui-kits/ui/kit-fill";

function picture(alpha: (x: number, y: number) => number) {
  const data = new Uint8ClampedArray(12 * 12 * 4);
  for (let y = 0; y < 12; y += 1) {
    for (let x = 0; x < 12; x += 1) {
      data[(y * 12 + x) * 4 + 3] = alpha(x, y);
    }
  }
  return data;
}

const inset = (x: number, y: number) => x > 0 && x < 11 && y > 0 && y < 11;

describe("the inside of a UI Kit piece", () => {
  it("accepts a solid face with an empty inset", () => {
    const solid = picture((x, y) => (inset(x, y) ? 255 : 0));
    expect(fillFault(solid, 12, 12)).toBeUndefined();
  });

  it("finds a see-through middle", () => {
    const ring = picture((x, y) =>
      inset(x, y) && (x < 3 || x > 8 || y < 3 || y > 8) ? 255 : 0
    );
    expect(fillFault(ring, 12, 12)).toBe("hollow");
  });

  it("finds a background left in the corners", () => {
    const left = picture((x, y) => (inset(x, y) ? 255 : 176));
    expect(fillFault(left, 12, 12)).toBe("background");
  });
});
