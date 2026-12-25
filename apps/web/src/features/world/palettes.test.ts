import { describe, expect, it } from "vitest";

import { split } from "./colour";
import { landColours, palettes, propColours } from "./palettes";
import type { Material, PaletteId } from "./palettes";

const ids: PaletteId[] = [
  "academy",
  "farm",
  "cherry",
  "lagoon",
  "lavender",
  "autumn",
  "rain",
  "frost",
  "dunes",
  "moon",
];

const luma = (colour: number) => {
  const [r = 0, g = 0, b = 0] = split(colour);
  return (r * 0.3 + g * 0.59 + b * 0.11) / 255;
};
/** Distance as the eye sees it: lightness counts as much as hue. */
function distance(one: number, other: number) {
  const [a = 0, b = 0, c = 0] = split(one);
  const [x = 0, y = 0, z = 0] = split(other);
  return Math.hypot((a - x) * 0.9, (b - y) * 1.2, (c - z) * 0.7);
}

/** What the violet of the ink shop paints on one of its storeys. */
const violetOn = (storey: "front" | "foot") =>
  propColours("autumn", "ink-shop", "bush", storey).materialAt(
    0x3c,
    0x18,
    0x72
  );

describe("the village palettes", () => {
  it.each(ids)("%s climbs from shade to light in every ramp", (id) => {
    const { ramps, ink } = palettes[id];
    for (const ramp of Object.values(ramps)) {
      expect(ramp).toHaveLength(7);
      const shades = ramp.map(luma);
      expect(shades).toStrictEqual(shades.toSorted((a, b) => a - b));
    }
    // One dark outline holds every sprite together.
    expect(luma(ink[0] ?? 0xff_ff_ff)).toBeLessThan(0.12);
  });

  it.each(ids)("%s keeps the parts of the village apart", (id) => {
    const { ramps } = palettes[id];
    const pairs: [Material, Material][] = [
      ["grass", "path"],
      ["grass", "roof"],
      ["grass", "fir"],
      ["grass", "bush"],
      ["roof", "shop"],
      ["roof", "wall"],
      ["path", "wall"],
      ["path", "roof"],
      ["wood", "light"],
    ];
    for (const [one, other] of pairs) {
      const gap = distance(ramps[one][3] ?? 0, ramps[other][3] ?? 0);
      expect(gap, `${one} and ${other}`).toBeGreaterThan(24);
    }
  });

  it("tells plaster, glass and outline apart", () => {
    const { ramps, ink } = palettes.autumn;
    const { recolour } = propColours("autumn", "ink-shop");
    const paint = (r: number, g: number, b: number) => {
      const [x = 0, y = 0, z = 0] = recolour(r, g, b);
      return x * 65_536 + y * 256 + z;
    };
    expect(ramps.wall).toContain(paint(0xff, 0xcc, 0x84));
    expect(ramps.light).toContain(paint(0xff, 0xcc, 0x3f));
    expect(ramps.roof).toContain(paint(0x84, 0x36, 0x75));
    expect(ink).toContain(paint(0x0c, 0x0c, 0x1b));
  });

  it("only the top storey of a shop has a roof", () => {
    expect(violetOn("front")).toBe("flower");
    expect(violetOn("foot")).toBe("wall");
  });

  it("the academy lawn stays as it is drawn", () => {
    expect(landColours("academy")(0x4d, 0x84, 0x59)).toStrictEqual([
      0x4d, 0x84, 0x59,
    ]);
  });
});
