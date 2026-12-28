import { describe, expect, it } from "vitest";

import {
  defaultTargetSize,
  editGridSettings,
  estimateSquareGrid,
  gridCellCount,
  initialGridSettings,
  manualGrid,
  sourcePixelsPerSpritePixel,
} from "../src/renderer/features/image-viewer/store/grid-settings";

describe(estimateSquareGrid, () => {
  it("uses the longer source and target sides", () => {
    expect(
      estimateSquareGrid(
        { width: 1312, height: 1199 },
        { width: 64, height: 64 }
      )
    ).toStrictEqual({ pitchX: 20.5, pitchY: 20.5, phaseX: 0, phaseY: 0 });
  });
});

describe(defaultTargetSize, () => {
  it.each([
    [
      { width: 1254, height: 1254 },
      { width: 64, height: 64 },
    ],
    [
      { width: 1000, height: 500 },
      { width: 64, height: 32 },
    ],
    [
      { width: 24, height: 48 },
      { width: 24, height: 48 },
    ],
    [
      { width: 4000, height: 8 },
      { width: 64, height: 1 },
    ],
  ])("starts %o at %o", (source, target) => {
    expect(defaultTargetSize(source)).toStrictEqual(target);
  });
});

describe("the grid of a sprite size", () => {
  const source = { width: 1254, height: 1254 };

  it("measures how much of the image one sprite pixel covers", () => {
    const target = { width: 64, height: 64 };
    expect(sourcePixelsPerSpritePixel(source, target, "pad").toFixed(1)).toBe(
      "19.6"
    );
    const wide = { width: 1000, height: 500 };
    expect(sourcePixelsPerSpritePixel(wide, target, "pad")).toBe(1000 / 64);
    expect(sourcePixelsPerSpritePixel(wide, target, "crop")).toBe(500 / 64);
  });

  it.each([
    [128, 4, 0, 32],
    [128, 4, 1, 32],
    [960, 60, 59.5, 16],
    [1000, 62.5, 62, 16],
    [1254, 78.25, 0.75, 16],
    [1000, 20.75, 1.75, 48],
    [1254, 19.5, 3, 64],
    [3, 8, 0, 1],
  ])("makes %i px in %d px cells from %d a sprite of %i", (...grid) => {
    const [length, pitch, phase, cells] = grid;
    expect(
      gridCellCount(
        { width: length, height: length },
        { pitchX: pitch, pitchY: pitch, phaseX: phase, phaseY: phase }
      )
    ).toStrictEqual({ width: cells, height: cells });
  });
});

describe(editGridSettings, () => {
  const automatic = initialGridSettings(null);

  it("stays empty until a pitch is typed, then makes a square grid", () => {
    expect(automatic).toStrictEqual({
      manual: false,
      pitchX: "",
      pitchY: "",
      phaseX: "",
      phaseY: "",
    });
    const manual = editGridSettings(automatic, { pitchX: "13" });
    expect(manualGrid(manual)).toStrictEqual({
      pitchX: 13,
      pitchY: 13,
      phaseX: 0,
      phaseY: 0,
    });
    const apart = editGridSettings(manual, { pitchY: "12" });
    expect(editGridSettings(apart, { pitchX: "11" })).toMatchObject({
      pitchX: "11",
      pitchY: "12",
    });
  });

  it("returns to automatic when the pitch is cleared", () => {
    const manual = editGridSettings(automatic, { pitchX: "13" });
    expect(editGridSettings(manual, { pitchX: "" })).toStrictEqual(automatic);
  });
});
