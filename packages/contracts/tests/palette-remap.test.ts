import { describe, expect, it } from "vitest";

import {
  applyPaletteRemapInputSchema,
  contract,
  paletteRemapInputSchema,
  paletteRemapListResultSchema,
  paletteRemapPreviewResultSchema,
  paletteRemapResultSchema,
} from "../src";
import examples from "./fixtures/palette-remap.json";

describe("Palette remap contract", () => {
  it("requires the selected saved palette and preview identity", () => {
    expect(paletteRemapInputSchema.parse(examples.input)).toStrictEqual(
      examples.input
    );
    expect(
      paletteRemapInputSchema.safeParse({ ...examples.input, paletteId: null })
        .success
    ).toBeFalsy();
    expect(
      applyPaletteRemapInputSchema.parse(examples.applyInput)
    ).toStrictEqual(examples.applyInput);
    expect(
      applyPaletteRemapInputSchema.safeParse({ remap: examples.input }).success
    ).toBeFalsy();
  });

  it("shares preview and saved result schemas", () => {
    expect(
      paletteRemapPreviewResultSchema.parse({ Ok: examples.preview })
    ).toStrictEqual({ Ok: examples.preview });
    expect(
      paletteRemapResultSchema.parse({ Ok: examples.result })
    ).toStrictEqual({
      Ok: examples.result,
    });
    expect(
      paletteRemapListResultSchema.parse({ Ok: [examples.result] })
    ).toStrictEqual({ Ok: [examples.result] });
  });

  it("declares typed errors", () => {
    for (const error of examples.errors) {
      expect(
        contract.editing.applyPaletteRemap["~orpc"].errorMap
      ).toHaveProperty(error);
      expect(paletteRemapResultSchema.parse({ Err: error })).toStrictEqual({
        Err: error,
      });
    }
  });
});
