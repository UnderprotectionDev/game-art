import { describe, expect, it } from "vitest";

import {
  answerReferenceCheckInputSchema,
  listReferenceChecksInputSchema,
  referenceChecksResultSchema,
} from "../src";
import checks from "./fixtures/reference-checks.json";

describe("Reference checks contract", () => {
  it("round trips the questions, an answer and typed failures", () => {
    expect(
      listReferenceChecksInputSchema.parse(checks.listInput)
    ).toStrictEqual(checks.listInput);
    expect(
      answerReferenceCheckInputSchema.parse(checks.answerInput)
    ).toStrictEqual(checks.answerInput);
    expect(referenceChecksResultSchema.parse(checks.result)).toStrictEqual(
      checks.result
    );
    for (const Err of checks.errors) {
      expect(referenceChecksResultSchema.parse({ Err })).toStrictEqual({ Err });
    }
  });

  it("has no question about style", () => {
    expect(
      answerReferenceCheckInputSchema.safeParse({
        ...checks.answerInput,
        purpose: "style",
      }).success
    ).toBeFalsy();
  });
});
