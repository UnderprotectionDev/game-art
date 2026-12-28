import { describe, expect, it } from "vitest";

import {
  alphaChanges,
  alphaStats,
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

/** One row of pixels with these alpha values. */
function row(...alpha: number[]) {
  const data = new Uint8ClampedArray(alpha.length * 4);
  for (const [index, value] of alpha.entries()) {
    data[index * 4 + 3] = value;
  }
  return alphaStats({ width: alpha.length, height: 1, data });
}

describe("alpha changes", () => {
  it("counts only pixels that become clear, solid or visible again", () => {
    expect(
      alphaChanges(row(0, 40, 200, 255, 0), row(0, 0, 255, 255, 255))
    ).toStrictEqual({ cleared: 1, solid: 1, restored: 1, total: 3 });
    expect(alphaChanges(row(0, 255), row(0, 255))?.total).toBe(0);
    expect(alphaChanges(row(0, 255), row(0, 255, 255))).toBeNull();
  });

  it("does not call nearly clear and nearly opaque pixels soft", () => {
    const stats = row(0, 1, 5, 6, 128, 249, 250, 254, 255);
    expect(stats.partial).toBe(7);
    expect(stats.soft).toBe(3);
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
