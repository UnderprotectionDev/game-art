import { describe, expect, it } from "vitest";

import {
  renameAssetInputSchema,
  renameAssetResultSchema,
  saveSetAsideInputSchema,
  setAsideResultSchema,
} from "../src";
import notes from "./fixtures/library-notes.json";

describe("Library notes contract", () => {
  it("round trips a rename, a set aside save and typed failures", () => {
    expect(renameAssetInputSchema.parse(notes.renameInput)).toStrictEqual(
      notes.renameInput
    );
    expect(saveSetAsideInputSchema.parse(notes.setAsideInput)).toStrictEqual(
      notes.setAsideInput
    );
    const saved = { Ok: notes.setAsideInput.resultIds };
    expect(setAsideResultSchema.parse(saved)).toStrictEqual(saved);
    for (const Err of notes.errors) {
      expect(renameAssetResultSchema.parse({ Err })).toStrictEqual({ Err });
      expect(setAsideResultSchema.parse({ Err })).toStrictEqual({ Err });
    }
  });

  it("rejects an empty selection and unknown fields", () => {
    expect(
      saveSetAsideInputSchema.safeParse({
        ...notes.setAsideInput,
        resultIds: [],
      }).success
    ).toBeFalsy();
    expect(
      renameAssetInputSchema.safeParse({
        ...notes.renameInput,
        path: "/tmp/knight",
      }).success
    ).toBeFalsy();
  });
});
