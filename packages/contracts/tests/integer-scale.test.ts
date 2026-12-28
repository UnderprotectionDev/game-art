import { describe, expect, it } from "vitest";

import {
  applyIntegerScaleInputSchema,
  integerScaleResultSchema,
  integerScaleListResultSchema,
  scaleRemovalPreviewResultSchema,
} from "../src";
import examples from "./fixtures/integer-scale.json";

describe("local integer scale contract", () => {
  it("accepts the shared Rust request and result", () => {
    expect(applyIntegerScaleInputSchema.parse(examples.input)).toStrictEqual(
      examples.input
    );
    expect(
      integerScaleResultSchema.parse({ Ok: examples.result })
    ).toStrictEqual({ Ok: examples.result });
    expect(
      integerScaleListResultSchema.parse({ Ok: [examples.result] })
    ).toStrictEqual({ Ok: [examples.result] });
  });

  it.each(examples.errors)("preserves error %s", (code) => {
    expect(integerScaleResultSchema.parse({ Err: code })).toStrictEqual({
      Err: code,
    });
  });

  it("rejects fractional factors and inconsistent result sizes", () => {
    for (const factor of [0, 1, 1.5, 16_385]) {
      expect(
        applyIntegerScaleInputSchema.safeParse({ ...examples.input, factor })
          .success
      ).toBeFalsy();
    }
    expect(
      integerScaleResultSchema.safeParse({
        Ok: {
          ...examples.result,
          candidate: { ...examples.result.candidate, width: 63 },
        },
      }).success
    ).toBeFalsy();
  });
});

describe("scale removal preview", () => {
  it("accepts mixed sprite pixels and rejects counts larger than the result", () => {
    const preview = {
      ...examples.result.settings.inputSize,
      png: "data:image/png;base64,",
      sha256: examples.result.candidate.sha256,
      mixedPixels: 3,
    };
    expect(
      scaleRemovalPreviewResultSchema.parse({ Ok: preview })
    ).toStrictEqual({
      Ok: preview,
    });
    expect(
      scaleRemovalPreviewResultSchema.safeParse({
        Ok: { ...preview, mixedPixels: preview.width * preview.height + 1 },
      }).success
    ).toBeFalsy();
  });
});
