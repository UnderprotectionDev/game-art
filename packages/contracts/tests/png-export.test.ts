import { describe, expect, it } from "vitest";

import {
  writtenPngInputSchema,
  writePngInputSchema,
  writePngResultSchema,
} from "../src/exports/write-png";
import fixture from "./fixtures/png-export.json";

describe("PNG export contract", () => {
  it("uses an approved Revision and a separate native selection, with no renderer path", () => {
    expect(writePngInputSchema.parse(fixture.input)).toStrictEqual(
      fixture.input
    );
    const request = { ...fixture.input, selectionId: fixture.selectionId };
    expect(writtenPngInputSchema.parse(request)).toStrictEqual(request);
    expect(writtenPngInputSchema.safeParse(fixture.input).success).toBeFalsy();
    expect(
      writtenPngInputSchema.safeParse({ ...request, path: fixture.result.path })
        .success
    ).toBeFalsy();
  });

  it("carries actual dimensions, saved Revision identity and validation", () => {
    expect(writePngResultSchema.parse({ Ok: fixture.result })).toStrictEqual({
      Ok: fixture.result,
    });
    for (const error of fixture.errors) {
      expect(writePngResultSchema.parse({ Err: error })).toStrictEqual({
        Err: error,
      });
    }
  });
});
