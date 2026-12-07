import { describe, expect, it } from "vitest";

import {
  importPngInputSchema,
  importedSourceInputSchema,
  importResultSchema,
  importedCandidatesResultSchema,
  importErrorSchema,
} from "../src";
import examples from "./fixtures/png-import.json";

describe("Single PNG import contracts", () => {
  it("validates shared project-scoped commands, candidate and errors", () => {
    expect(importPngInputSchema.parse(examples.input)).toStrictEqual(
      examples.input
    );
    expect(importedSourceInputSchema.parse(examples.sourceInput)).toStrictEqual(
      examples.sourceInput
    );
    expect(importResultSchema.parse({ Ok: examples.candidate })).toStrictEqual({
      Ok: examples.candidate,
    });
    expect(
      importedCandidatesResultSchema.parse({ Ok: [examples.candidate] })
    ).toStrictEqual({ Ok: [examples.candidate] });
    for (const code of examples.errors) {
      expect(importErrorSchema.parse(code)).toBe(code);
      expect(importResultSchema.parse({ Err: code })).toStrictEqual({
        Err: code,
      });
    }
    for (const invalid of examples.invalidInputs) {
      expect(importPngInputSchema.safeParse(invalid).success).toBeFalsy();
    }
  });
});
