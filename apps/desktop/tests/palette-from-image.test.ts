import { describe, expect, it } from "vitest";

import {
  MAX_SEED_COLORS,
  paletteColors,
  sampledColors,
} from "../src/renderer/features/styles/ui/palette-from-image";

const grey = (value: number) =>
  `#${value.toString(16).padStart(2, "0").repeat(3)}`;

describe("palette from an image", () => {
  it("keeps every colour of a small palette, most used first", () => {
    const used = new Map([
      ["#0a0b0c", 4],
      ["#ff8800", 90],
      ["#ff8801", 12],
    ]);
    expect(paletteColors(used)).toStrictEqual([
      "#FF8800",
      "#FF8801",
      "#0A0B0C",
    ]);
  });

  it("merges close shades until a rich image fits", () => {
    const used = new Map(
      Array.from({ length: 256 }, (_, value) => [grey(value), 256 - value])
    );
    const colors = paletteColors(used);
    expect(colors.length).toBeLessThanOrEqual(MAX_SEED_COLORS);
    expect(colors.length).toBeGreaterThan(8);
    expect(colors[0]).toBe("#000000");
    expect(new Set(colors).size).toBe(colors.length);
  });

  it("samples a large image evenly and skips transparent pixels", () => {
    const [width, height] = [1024, 512];
    const data = new Uint8ClampedArray(width * height * 4);
    for (let pixel = 0; pixel < width * height; pixel += 1) {
      const left = pixel % width < width / 2;
      data.set(left ? [255, 0, 16, 255] : [0, 9, 0, 0], pixel * 4);
    }
    const used = sampledColors({ width, height, data });
    expect([...used.keys()]).toStrictEqual(["#ff0010"]);
    expect(used.get("#ff0010")).toBeLessThanOrEqual(65_536);
  });

  it("has no colours for a transparent image", () => {
    expect(paletteColors(new Map())).toStrictEqual([]);
  });
});
