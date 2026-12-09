import { describe, expect, it } from "vitest";

import {
  applyPixelGridInputSchema,
  pixelGridResultSchema,
  pixelGridInspectionResultSchema,
  pixelGridListResultSchema,
} from "../src";
import examples from "./fixtures/pixel-grid.json";

describe("local pixel grid contract", () => {
  it("accepts the shared Rust request, inspection, result and errors", () => {
    expect(applyPixelGridInputSchema.parse(examples.input)).toStrictEqual(
      examples.input
    );
    expect(
      pixelGridInspectionResultSchema.parse({ Ok: examples.inspection })
    ).toStrictEqual({ Ok: examples.inspection });
    expect(pixelGridResultSchema.parse({ Ok: examples.result })).toStrictEqual({
      Ok: examples.result,
    });
    expect(
      pixelGridListResultSchema.parse({ Ok: [examples.result] })
    ).toStrictEqual({
      Ok: [examples.result],
    });
  });

  it.each(examples.errors)("preserves error %s", (code) => {
    expect(pixelGridResultSchema.parse({ Err: code })).toStrictEqual({
      Err: code,
    });
  });

  it("rejects native sizing and invalid local grid parameters", () => {
    expect(
      applyPixelGridInputSchema.safeParse({
        ...examples.input,
        nativeSize: "32x32",
      }).success
    ).toBeFalsy();
    expect(
      applyPixelGridInputSchema.safeParse({
        ...examples.input,
        targetSize: { width: 129, height: 32 },
      }).success
    ).toBeFalsy();
    expect(
      applyPixelGridInputSchema.safeParse({
        ...examples.input,
        manualGrid: { pitchX: 4, pitchY: 4, phaseX: 4, phaseY: 0 },
      }).success
    ).toBeFalsy();
  });
});
