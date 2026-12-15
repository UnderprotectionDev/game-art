import { describe, expect, it } from "vitest";

import {
  galleryListResultSchema,
  galleryPreviewResultSchema,
  galleryPreviewInputSchema,
  projectAssetsInputSchema,
} from "../src";
import examples from "./fixtures/library.json";

describe("Library contract", () => {
  it("round trips project-scoped gallery and preview requests and typed failures", () => {
    expect(projectAssetsInputSchema.parse(examples.input)).toStrictEqual(
      examples.input
    );
    expect(
      galleryPreviewInputSchema.parse(examples.previewInput)
    ).toStrictEqual(examples.previewInput);
    expect(
      galleryPreviewInputSchema.parse(examples.sourcePreviewInput)
    ).toStrictEqual(examples.sourcePreviewInput);
    expect(
      galleryListResultSchema.parse({ Ok: examples.gallery })
    ).toStrictEqual({
      Ok: examples.gallery,
    });
    for (const error of examples.errors) {
      expect(galleryListResultSchema.parse({ Err: error })).toStrictEqual({
        Err: error,
      });
      expect(galleryPreviewResultSchema.parse({ Err: error })).toStrictEqual({
        Err: error,
      });
    }
    expect(
      galleryPreviewInputSchema.safeParse({
        ...examples.sourcePreviewInput,
        path: "/tmp/knight.png",
      }).success
    ).toBeFalsy();
  });
});
