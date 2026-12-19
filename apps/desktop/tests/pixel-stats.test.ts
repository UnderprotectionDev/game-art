import { describe, expect, it } from "vitest";

import { pixelStats } from "../src/renderer/features/editor/canvas/pixel-stats";

/** Columns 0–199 clear, 200–399 at α 128, the rest opaque. */
function alphaAt(x: number) {
  if (x < 200) {
    return 0;
  }
  return x < 400 ? 128 : 255;
}

describe("pixel stats", () => {
  it("counts a large translucent HD image without exhausting the stack", () => {
    const width = 1136;
    const height = 1385;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let index = 0; index < width * height; index += 1) {
      data[index * 4] = 200;
      data[index * 4 + 3] = alphaAt(index % width);
    }
    const stats = pixelStats({ width, height, data });
    expect(stats).toMatchObject({
      transparent: 200 * height,
      partial: 200 * height,
      opaque: 736 * height,
      partialRange: [128, 128],
      partialEdge: "interior",
    });
    expect([...stats.colors]).toStrictEqual([["#c80000", 936 * height]]);
    expect([...stats.opaqueColors]).toStrictEqual([["#c80000", 736 * height]]);
  });
});
