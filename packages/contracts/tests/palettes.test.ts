import { describe, expect, it } from "vitest";

import {
  contract,
  listPalettesInputSchema,
  savePaletteInputSchema,
  savePaletteResultSchema,
  listPalettesResultSchema,
  paletteErrorSchema,
} from "../src";
import examples from "./fixtures/palettes.json";

describe("Palette contracts", () => {
  it("shares the palette command, saved identity, colors and error codes", () => {
    expect(listPalettesInputSchema.parse(examples.listInput)).toStrictEqual(
      examples.listInput
    );
    expect(savePaletteInputSchema.parse(examples.saveInput)).toStrictEqual(
      examples.saveInput
    );
    expect(
      savePaletteResultSchema.parse({ Ok: examples.palette })
    ).toStrictEqual({
      Ok: examples.palette,
    });
    expect(listPalettesResultSchema.parse(examples.listResult)).toStrictEqual(
      examples.listResult
    );
    for (const code of examples.errors) {
      expect(paletteErrorSchema.parse(code)).toBe(code);
      expect(contract.styles.savePalette["~orpc"].errorMap).toHaveProperty(
        code
      );
      expect(contract.styles.listPalettes["~orpc"].errorMap).toHaveProperty(
        code
      );
    }
    for (const invalid of examples.invalidInputs) {
      expect(savePaletteInputSchema.safeParse(invalid).success).toBeFalsy();
    }
  });

  it("requires a listing object with both arrays", () => {
    expect(
      listPalettesResultSchema.safeParse({ Ok: [examples.palette] }).success
    ).toBeFalsy();
    expect(
      listPalettesResultSchema.safeParse({ Ok: { palettes: [] } }).success
    ).toBeFalsy();
  });
});
