import { describe, expect, it } from "vitest";

import {
  characterCardResultSchema,
  characterCardsResultSchema,
  linkCharacterAssetInputSchema,
  projectAssetsInputSchema,
  unlinkCharacterAssetInputSchema,
} from "../src";
import fixture from "./fixtures/characters.json";

describe("Character Card contract", () => {
  it("round trips inputs, outputs, and errors", () => {
    expect(projectAssetsInputSchema.parse(fixture.listInput)).toStrictEqual(
      fixture.listInput
    );
    expect(
      linkCharacterAssetInputSchema.parse(fixture.linkInput)
    ).toStrictEqual(fixture.linkInput);
    expect(
      unlinkCharacterAssetInputSchema.parse(fixture.unlinkInput)
    ).toStrictEqual(fixture.unlinkInput);
    expect(characterCardsResultSchema.parse(fixture.listResult)).toStrictEqual(
      fixture.listResult
    );
    for (const result of [fixture.linkResult, fixture.unlinkResult]) {
      expect(characterCardResultSchema.parse(result)).toStrictEqual(result);
    }
    for (const Err of fixture.errors) {
      expect(characterCardResultSchema.parse({ Err })).toStrictEqual({ Err });
      expect(characterCardsResultSchema.parse({ Err })).toStrictEqual({ Err });
    }
  });
});
