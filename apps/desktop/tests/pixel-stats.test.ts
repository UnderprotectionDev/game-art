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
    expect(stats.transparent).toBe(200 * height);
    expect(stats.partial).toBe(200 * height);
    expect(stats.opaque).toBe(736 * height);
    expect(stats.partialRange).toStrictEqual([128, 128]);
    expect(stats.partialEdge).toBe("interior");
  });
});
