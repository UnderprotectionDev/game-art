import { describe, expect, it } from "vitest";

import {
  nativeVfxEffectResultSchema,
  vfxEffectInputSchema,
  vfxErrors,
} from "../src";
import examples from "./fixtures/vfx.json";

describe("Effect contract", () => {
  it("round trips an opened effect with its rim box and nearest own colour", () => {
    expect(vfxEffectInputSchema.parse(examples.effectInput)).toStrictEqual(
      examples.effectInput
    );
    expect(
      nativeVfxEffectResultSchema.parse(examples.openResult)
    ).toStrictEqual(examples.openResult);
  });

  it("names every failure", () => {
    expect(Object.keys(vfxErrors)).toStrictEqual(examples.errors);
    for (const Err of examples.errors) {
      expect(nativeVfxEffectResultSchema.parse({ Err })).toStrictEqual({ Err });
    }
  });
});
