import { describe, expect, it } from "vitest";

import {
  applyHdResizeInputSchema,
  hdFitSchema,
  hdResizeFits,
  hdResizeResultSchema,
} from "../src";
import fixture from "./fixtures/hd-resize.json";

describe("HD Resize contract", () => {
  it("accepts Source and exact 4K Cover while rejecting Stretch and missing Target Size", () => {
    expect(applyHdResizeInputSchema.parse(fixture.sourceSize)).toStrictEqual(
      fixture.sourceSize
    );
    expect(applyHdResizeInputSchema.parse(fixture.cover4K)).toStrictEqual(
      fixture.cover4K
    );
    expect(
      applyHdResizeInputSchema.safeParse(fixture.invalidFit).success
    ).toBeFalsy();
    expect(
      applyHdResizeInputSchema.safeParse({
        ...fixture.sourceSize,
        targetSize: undefined,
      }).success
    ).toBeFalsy();
    expect(hdResizeResultSchema.parse(fixture.processingLimit)).toStrictEqual(
      fixture.processingLimit
    );
  });

  it("validates the saved 4K dimensions independently of Source and fitted artwork", () => {
    expect(hdResizeResultSchema.parse(fixture.prepared4K)).toStrictEqual(
      fixture.prepared4K
    );
    const { candidate, settings } = fixture.prepared4K.Ok;
    expect(
      hdResizeResultSchema.safeParse({
        Ok: { candidate: { ...candidate, ...settings.sourceSize }, settings },
      }).success
    ).toBeFalsy();
  });

  it.each(fixture.processingBudget)(
    "predicts whether Rust can process $inputSize.width × $inputSize.height with $fit to $targetSize.width × $targetSize.height",
    ({ inputSize, targetSize, fit, fits }) => {
      expect(hdResizeFits(inputSize, targetSize, hdFitSchema.parse(fit))).toBe(
        fits
      );
    }
  );
});
