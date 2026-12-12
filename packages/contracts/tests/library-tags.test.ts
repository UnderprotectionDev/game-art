import { describe, expect, it } from "vitest";

import {
  galleryListInputSchema,
  galleryListResultSchema,
  saveAssetTagsInputSchema,
  saveAssetTagsResultSchema,
} from "../src";
import tags from "./fixtures/library-tags.json";
import gallery from "./fixtures/library.json";

describe("Library tag contract", () => {
  it("round trips search, saved tags, and typed failures", () => {
    expect(galleryListInputSchema.parse(tags.listInput)).toStrictEqual(
      tags.listInput
    );
    expect(saveAssetTagsInputSchema.parse(tags.saveInput)).toStrictEqual(
      tags.saveInput
    );
    const found = { Ok: { ...gallery.gallery, ...tags.listMatches } };
    expect(galleryListResultSchema.parse(found)).toStrictEqual(found);
    expect(
      saveAssetTagsResultSchema.parse({ Ok: tags.savedTags })
    ).toStrictEqual({ Ok: tags.savedTags });
    for (const Err of tags.saveErrors) {
      expect(saveAssetTagsResultSchema.parse({ Err })).toStrictEqual({ Err });
    }
    expect(
      galleryListResultSchema.parse({ Err: tags.filterError })
    ).toStrictEqual({
      Err: tags.filterError,
    });
  });

  it("rejects paths, excessive inputs, and control characters", () => {
    expect(
      saveAssetTagsInputSchema.safeParse({
        ...tags.saveInput,
        path: "/tmp/knight",
      }).success
    ).toBeFalsy();
    expect(
      saveAssetTagsInputSchema.safeParse({
        ...tags.saveInput,
        tags: ["bad\u0000tag"],
      }).success
    ).toBeFalsy();
    expect(
      saveAssetTagsInputSchema.safeParse({
        ...tags.saveInput,
        tags: ["😀".repeat(25)],
      }).success
    ).toBeFalsy();
    expect(
      galleryListInputSchema.safeParse({
        ...tags.listInput,
        filter: { text: "a".repeat(129) },
      }).success
    ).toBeFalsy();
  });
});
