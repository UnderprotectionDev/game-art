import {
  contract,
  getStyleProfileInputSchema,
  getStyleProfileResultSchema,
  saveStyleProfileInputSchema,
  saveStyleProfileResultSchema,
} from "@gameartcraft/contracts";
import { describe, expect, it } from "vitest";

import examples from "./fixtures/style-profile.json";

describe("Style Profile contract", () => {
  it("transports the same named profile, selection and errors as Rust", () => {
    expect(getStyleProfileInputSchema.parse(examples.getInput)).toStrictEqual(
      examples.getInput
    );
    expect(saveStyleProfileInputSchema.parse(examples.saveInput)).toStrictEqual(
      examples.saveInput
    );
    expect(
      saveStyleProfileResultSchema.parse({ Ok: examples.styleProfile })
    ).toStrictEqual({ Ok: examples.styleProfile });
    expect(
      getStyleProfileResultSchema.parse({ Ok: examples.styleProfile })
    ).toStrictEqual({ Ok: examples.styleProfile });
    expect(getStyleProfileResultSchema.parse({ Ok: null })).toStrictEqual({
      Ok: null,
    });
    for (const code of examples.errors) {
      expect(saveStyleProfileResultSchema.parse({ Err: code })).toStrictEqual({
        Err: code,
      });
      expect(getStyleProfileResultSchema.parse({ Err: code })).toStrictEqual({
        Err: code,
      });
      expect(contract.styles.saveStyleProfile["~orpc"].errorMap).toHaveProperty(
        code
      );
      expect(contract.styles.getStyleProfile["~orpc"].errorMap).toHaveProperty(
        code
      );
    }
  });

  it("allows no palette or reference but rejects a lock without a saved palette", () => {
    const optional = {
      ...examples.saveInput,
      paletteId: null,
      paletteLock: false,
      referenceRevisionId: null,
    };
    expect(saveStyleProfileInputSchema.parse(optional)).toStrictEqual(optional);
    expect(
      saveStyleProfileInputSchema.safeParse({ ...optional, paletteLock: true })
        .success
    ).toBeFalsy();
    expect(
      saveStyleProfileInputSchema.safeParse({ ...optional, name: " " }).success
    ).toBeFalsy();
  });

  it("uses the native UTF-16 limit for saved reference names", () => {
    const id = examples.styleProfile.reference.revisionId;
    expect(
      saveStyleProfileInputSchema.safeParse({
        ...examples.saveInput,
        referenceNames: { [id]: "🦉".repeat(40) },
      }).success
    ).toBeTruthy();
    expect(
      saveStyleProfileInputSchema.safeParse({
        ...examples.saveInput,
        referenceNames: { [id]: "🦉".repeat(41) },
      }).success
    ).toBeFalsy();
  });
});
