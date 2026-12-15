import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  colorVariantInputSchema,
  colorVariantListResultSchema,
  colorVariantPreviewMetadataResultSchema,
  colorVariantPreviewResultSchema,
  colorVariantResultSchema,
  contract,
  importedSourceInputSchema,
  saveColorVariantInputSchema,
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
      const error = { Err: code };
      expect(
        colorVariantPreviewMetadataResultSchema.parse(error)
      ).toStrictEqual(error);
      expect(colorVariantPreviewResultSchema.parse(error)).toStrictEqual(error);
      expect(colorVariantResultSchema.parse(error)).toStrictEqual(error);
      expect(colorVariantListResultSchema.parse(error)).toStrictEqual(error);
      for (const command of [
        contract.editing.previewColorVariant,
        contract.editing.applyColorVariant,
        contract.editing.listColorVariants,
      ]) {
        expect(command["~orpc"].errorMap).toHaveProperty(code);
      }
    }
    expect(
      contract.editing.colorVariantPreview["~orpc"].errorMap
    ).toHaveProperty("ARTIFACT_UNAVAILABLE");
  });

  it("shares apply, list and saved-preview requests with Rust", () => {
    expect(
      saveColorVariantInputSchema.parse(examples.applyInput)
    ).toStrictEqual(examples.applyInput);
    expect(importedSourceInputSchema.parse(examples.listInput)).toStrictEqual(
      examples.listInput
    );
    expect(
      importedSourceInputSchema.parse(examples.savedPreviewInput)
    ).toStrictEqual(examples.savedPreviewInput);
  });

  it("shares preview bytes, Candidate and list outputs with Rust", () => {
    expect(
      colorVariantResultSchema.parse({ Ok: examples.result })
    ).toStrictEqual({ Ok: examples.result });
    expect(
      colorVariantListResultSchema.parse({ Ok: [examples.result] })
    ).toStrictEqual({ Ok: [examples.result] });
    expect(
      colorVariantPreviewResultSchema.parse({ Ok: examples.preview })
    ).toStrictEqual({ Ok: examples.preview });
    for (const [url, bytes] of [
      [examples.preview.png, examples.pngBytes],
      [examples.preview.matchesPng, examples.matchesPngBytes],
    ] as const) {
      expect(url).toBe(
        `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`
      );
    }
  });

  it("shares the reviewed PNG hash across preview and publication", () => {
    expect(
      createHash("sha256").update(Buffer.from(examples.pngBytes)).digest("hex")
    ).toBe(examples.result.sha256);
    expect(examples.applyInput.expectedSha256).toBe(examples.result.sha256);
  });
});
