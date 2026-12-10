import { describe, expect, it } from "vitest";

import { approvalInputSchema, approvalResultSchema } from "../src";
import fixture from "./fixtures/candidate-approval.json";

describe("Candidate approval contract", () => {
  it("round trips shared preparation evidence, approved identity, and typed errors", () => {
    expect(approvalInputSchema.parse(fixture.input)).toStrictEqual(
      fixture.input
    );
    expect(approvalResultSchema.parse({ Ok: fixture.approval })).toStrictEqual({
      Ok: fixture.approval,
    });
    for (const error of fixture.errors) {
      expect(approvalResultSchema.parse({ Err: error })).toStrictEqual({
        Err: error,
      });
    }
    expect(
      approvalInputSchema.safeParse({ ...fixture.input, targetPng: "forged" })
        .success
    ).toBeFalsy();
  });
});
