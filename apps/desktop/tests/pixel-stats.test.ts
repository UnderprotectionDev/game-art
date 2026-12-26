import { describe, expect, it } from "vitest";

import {
  clearedBelow,
  matchesOpaqueBorder,
  offPalette,
  offPaletteCount,
  pixelStats,
} from "../src/renderer/features/editor/canvas/pixel-stats";

/** Columns 0–199 clear, 200–399 at α 128, the rest opaque. */
function alphaAt(x: number) {
  if (x < 200) {
    return 0;
  }
  return x < 400 ? 128 : 255;
}

describe("pixel stats", () => {
  it("counts exact visible levels as the cutoff moves in both directions", () => {
    const levels = [0, 1, 14, 14, 15, 16, 127, 254, 255];
    const stats = pixelStats({
      width: levels.length,
      height: 1,
      data: new Uint8ClampedArray(levels.flatMap((a) => [0, 0, 0, a])),
    });
    for (let cutoff = 255; cutoff >= 0; cutoff -= 1) {
      const cleared = levels.filter((a) => a > 0 && a < cutoff);
      expect(clearedBelow(stats, cutoff)).toStrictEqual({
        count: cleared.length,
        range: cleared.length > 0 ? [cleared[0], cleared.at(-1)] : undefined,
      });
    }
    expect(clearedBelow(stats, 15)).toStrictEqual({ count: 3, range: [1, 14] });
  });

  it("counts a large translucent HD image without exhausting the stack", () => {
    const width = 1136;
    const height = 1385;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let index = 0; index < width * height; index += 1) {
      data[index * 4] = 200;
      data[index * 4 + 3] = alphaAt(index % width);
    }
    const stats = pixelStats({ width, height, data });
    expect(clearedBelow(stats, 129)).toStrictEqual({
      count: 200 * height,
      range: [128, 128],
    });
    expect(stats).toMatchObject({
      transparent: 200 * height,
      partial: 200 * height,
      opaque: 736 * height,
      partialRange: [128, 128],
      partialEdge: "interior",
    });
    expect([...stats.colors]).toStrictEqual([["#c80000", 936 * height]]);
  });
});

describe("palette checks", () => {
  const stats = pixelStats({
    width: 6,
    height: 1,
    data: new Uint8ClampedArray([
      255, 0, 0, 255, 0, 0, 255, 128, 0, 255, 0, 255, 0, 255, 0, 255, 170, 187,
      204, 255, 255, 255, 255, 0,
    ]),
  });

  it("counts distinct visible colors and preserves frequency and tie order", () => {
    const palette = ["#AABBCC", "#aabbcc", "#ffffff", "#000000"];
    expect(offPaletteCount(stats, palette)).toBe(3);
    expect(offPalette(stats, palette)).toStrictEqual([
      { color: "#00ff00", pixels: 2 },
      { color: "#ff0000", pixels: 1 },
      { color: "#0000ff", pixels: 1 },
    ]);
  });

  it("agrees with detail rows for empty and complete palettes", () => {
    for (const palette of [[], [...stats.colors.keys()]]) {
      expect(offPaletteCount(stats, palette)).toBe(
        offPalette(stats, palette).length
      );
    }
  });
});

describe("opaque border matching", () => {
  it("uses inclusive per-channel distance and ignores interior and translucent pixels", () => {
    const width = 3;
    const height = 3;
    const data = new Uint8ClampedArray(width * height * 4);
    const sample = [10, 200, 40] as const;
    data.set([...sample, 0], 0);
    data.set([...sample, 254], 4);
    data.set([...sample, 255], 16);
    const pixels = { width, height, data };
    expect(matchesOpaqueBorder(pixels, sample, 7)).toBeFalsy();

    data.set([17, 193, 47, 255], 20);
    expect(matchesOpaqueBorder(pixels, sample, 7)).toBeTruthy();
    expect(matchesOpaqueBorder(pixels, sample, 6)).toBeFalsy();
  });
});
