import { describe, expect, it } from "vitest";

import {
  contract,
  deleteReferenceSetInputSchema,
  deleteReferenceSetResultSchema,
  listReferenceSetsResultSchema,
  projectAssetsInputSchema,
  referenceErrorSchema,
  saveReferenceSetInputSchema,
  saveReferenceSetResultSchema,
} from "../src";
import examples from "./fixtures/reference-sets.json";

describe("Reference Set contracts", () => {
  it("shares project-scoped commands with Rust", () => {
    expect(projectAssetsInputSchema.parse(examples.listInput)).toStrictEqual(
      examples.listInput
    );
    expect(saveReferenceSetInputSchema.parse(examples.saveInput)).toStrictEqual(
      examples.saveInput
    );
    expect(
      deleteReferenceSetInputSchema.parse(examples.deleteInput)
    ).toStrictEqual(examples.deleteInput);
  });

  it("shares pinned pictures and results with Rust", () => {
    expect(
      saveReferenceSetResultSchema.parse(examples.saveResult)
    ).toStrictEqual(examples.saveResult);
    expect(
      listReferenceSetsResultSchema.parse(examples.listResult)
    ).toStrictEqual(examples.listResult);
    expect(
      deleteReferenceSetResultSchema.parse(examples.deleteResult)
    ).toStrictEqual(examples.deleteResult);
  });

  it("shares Reference Set errors with Rust", () => {
    const { listSets, saveSet, deleteSet } = contract.references;
    for (const code of examples.errors) {
      expect(referenceErrorSchema.parse(code)).toBe(code);
      for (const command of [listSets, saveSet, deleteSet]) {
        expect(command["~orpc"].errorMap).toHaveProperty(code);
      }
    }
  });

  it("rejects invalid names and repeated pictures", () => {
    for (const invalid of examples.invalidInputs) {
      expect(
        saveReferenceSetInputSchema.safeParse(invalid).success
      ).toBeFalsy();
    }
  });
});
