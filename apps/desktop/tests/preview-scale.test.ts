import { describe, expect, it } from "vitest";

import {
  fitScale,
  fitSourceScale,
  scaleLabel,
} from "../src/renderer/features/image-viewer/ui/preview-scale";

const stage = { width: 700, height: 413 };
const square = (edge: number) => ({ width: edge, height: edge });

describe("preview scale", () => {
  it("fits small sources into short comparison rows at fractional DPI", () => {
    expect(fitSourceScale({ width: 200, height: 56 }, square(128), 1.25)).toBe(
      70 / 128
    );
    expect(fitSourceScale(square(200), square(64), 1)).toBe(3);
  });

  it.each([
    ["rounds pixel art down to a whole scale", square(64), 1, false, "6×"],
    ["counts Retina device pixels", square(64), 2, false, "12×"],
    [
      "reduces a large Source to a whole percent",
      square(1254),
      1,
      false,
      "32%",
    ],
    ["enlarges HD by a whole percent", square(400), 1, true, "103%"],
  ])("%s", (_name, image, dpr, hd, label) => {
    expect(scaleLabel(fitScale(stage, image, dpr, hd), hd)).toBe(label);
  });

  it("keeps a target at 1× when the box is smaller", () => {
    expect(fitScale(square(90), square(128), 1)).toBe(1);
  });
});
