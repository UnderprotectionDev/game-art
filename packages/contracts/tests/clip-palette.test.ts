import { describe, expect, it } from "vitest";

import {
  applyClipPaletteInputSchema,
  applyClipPaletteResultSchema,
  clipPaletteInputSchema,
  clipPaletteRecipeSchema,
  nativeClipPalettePreviewResultSchema,
} from "../src";
import fixture from "./fixtures/clip-palette.json";

describe("clip palette contracts", () => {
  it("shares the input and recipe JSON with Rust", () => {
    expect(clipPaletteInputSchema.parse(fixture.input)).toStrictEqual(
      fixture.input
    );
    expect(applyClipPaletteInputSchema.parse(fixture.apply)).toStrictEqual(
      fixture.apply
    );
    expect(clipPaletteRecipeSchema.parse(fixture.recipe)).toStrictEqual(
      fixture.recipe
    );
  });

  it("shares preview, apply and stale output JSON with Rust", () => {
    expect(
      nativeClipPalettePreviewResultSchema.parse(fixture.preview)
    ).toStrictEqual(fixture.preview);
    expect(applyClipPaletteResultSchema.parse(fixture.applied)).toStrictEqual(
      fixture.applied
    );
    expect(applyClipPaletteResultSchema.parse(fixture.stale)).toStrictEqual(
      fixture.stale
    );
  });
});
