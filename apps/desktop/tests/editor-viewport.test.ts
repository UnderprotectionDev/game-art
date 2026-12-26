import { describe, expect, it } from "vitest";

import {
  fitScale,
  stepZoom,
  zoomLabel,
} from "../src/renderer/features/editor/store/editor-store";
import { comparisonZoom } from "../src/renderer/features/library/ui/library-camera";

describe("editor viewport", () => {
  it("steps beyond both independently fitted revisions", () => {
    expect(comparisonZoom(0.2, 0.8, -1, 1)).toBe(0.125);
    expect(comparisonZoom(0.8, 0.2, 1, 2)).toBe(1);
    expect(comparisonZoom(0.05, 0.8, -1, 2)).toBeUndefined();
  });

  it.each([0, 64, 80])(
    "keeps a positive scale while measuring a %i px pane",
    (width) => {
      expect(
        fitScale({ width, height: 300 }, { width: 32, height: 32 }, 1)
      ).toBe(1);
    }
  );

  it("fits a reduced image within the narrower split pane", () => {
    expect(
      fitScale({ width: 144, height: 360 }, { width: 128, height: 128 }, 1)
    ).toBe(0.5);
  });

  it.each([1, 1.2, 1.25, 1.5, 2])(
    "uses whole device pixels at display scale %d",
    (dpr) => {
      const fit = fitScale(
        { width: 540, height: 540 },
        { width: 128, height: 128 },
        dpr
      );
      expect(fit * dpr).toBeCloseTo(Math.round(fit * dpr));
      expect(fit * 128).toBeLessThanOrEqual(428);
      expect(stepZoom(1 / dpr, 1, dpr) * dpr).toBeCloseTo(2);
      expect(stepZoom(2 / dpr, -1, dpr) * dpr).toBeCloseTo(1);
    }
  );

  it("fits continuous-tone HD content without quantizing its size on Retina", () => {
    const fit = fitScale(
      { width: 1100, height: 900 },
      { width: 1024, height: 1024 },
      2,
      true
    );
    expect(fit * 1024).toBe(820);
    expect(stepZoom(1, 1, 2)).toBe(1.5);
    expect(stepZoom(1, -1, 2)).toBe(0.5);
  });

  it("labels magnification in device pixels without rounding fractional zoom to whole pixels", () => {
    expect(zoomLabel("actual", 2)).toBe("1×");
    expect(zoomLabel(2, 2)).toBe("4×");
    expect(zoomLabel(1, 1.25)).toBe("125%");
  });
});
