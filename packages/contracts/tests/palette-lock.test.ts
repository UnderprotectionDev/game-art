import { Buffer } from "node:buffer";

import { describe, expect, it } from "vitest";

import {
  contract,
  applyPaletteLockInputSchema,
  paletteLockResultSchema,
  paletteLockListResultSchema,
  paletteLockErrorSchema,
} from "../src";
import examples from "./fixtures/palette-lock.json";

describe("Palette Lock contract", () => {
  it("validates shared local edit inputs, results, and errors", () => {
    expect(applyPaletteLockInputSchema.parse(examples.input)).toStrictEqual(
      examples.input
    );
    expect(
      applyPaletteLockInputSchema.parse(examples.unlockedInput)
    ).toStrictEqual(examples.unlockedInput);
    expect(
      paletteLockResultSchema.parse({ Ok: examples.result })
    ).toStrictEqual({
      Ok: examples.result,
    });
    expect(
      paletteLockListResultSchema.parse({ Ok: [examples.result] })
    ).toStrictEqual({
      Ok: [examples.result],
    });
  });

  it("exposes typed procedure inputs and errors", () => {
    for (const error of examples.errors) {
      expect(paletteLockErrorSchema.parse(error)).toBe(error);
      expect(
        contract.editing.applyPaletteLock["~orpc"].errorMap
      ).toHaveProperty(error);
      expect(paletteLockResultSchema.parse({ Err: error })).toStrictEqual({
        Err: error,
      });
    }
    expect(
      contract.editing.paletteLockPreview["~orpc"].inputSchema?.parse(
        examples.previewInput
      )
    ).toStrictEqual(examples.previewInput);
    expect(
      contract.editing.listPaletteLockResults["~orpc"].inputSchema?.parse(
        examples.listInput
      )
    ).toStrictEqual(examples.listInput);
  });

  it("accepts the shared real PNG preview and declares the unavailable error", () => {
    const dataUrl = `data:image/png;base64,${Buffer.from(examples.preview.pngBytes).toString("base64")}`;
    expect(dataUrl).toBe(examples.preview.dataUrl);
    expect(
      contract.editing.paletteLockPreview["~orpc"].outputSchema?.parse(dataUrl)
    ).toBe(examples.preview.dataUrl);
    expect(
      contract.editing.paletteLockPreview["~orpc"].errorMap
    ).toHaveProperty(paletteLockErrorSchema.parse(examples.preview.error));
  });
});
