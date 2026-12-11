import { describe, expect, it } from "vitest";

import {
  colorVariantInputSchema,
  colorVariantPreviewMetadataResultSchema,
} from "../src";
import examples from "./fixtures/color-variant.json";

describe("Color variant contract", () => {
  it("roundtrips the shared uint64 string and preview/error contract without precision loss", () => {
    const parsed = colorVariantInputSchema.parse(examples.input);
    const encoded = JSON.stringify(parsed);
    const roundtrip: unknown = JSON.parse(encoded);
    expect(colorVariantInputSchema.parse(roundtrip)).toStrictEqual(
      examples.input
    );
    for (const seed of examples.invalidSeeds) {
      expect(
        colorVariantInputSchema.safeParse({
          ...examples.input,
          material: { ...examples.input.material, seed },
        }).success
      ).toBeFalsy();
    }
    expect(
      colorVariantPreviewMetadataResultSchema.parse({ Ok: examples.metadata })
    ).toStrictEqual({ Ok: examples.metadata });
    for (const code of examples.errors) {
      expect(
        colorVariantPreviewMetadataResultSchema.parse({ Err: code })
      ).toStrictEqual({ Err: code });
    }
  });
});
