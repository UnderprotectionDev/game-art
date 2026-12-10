import { describe, expect, it } from "vitest";

import {
  approvalInputSchema,
  approvalResultSchema,
  projectSchema,
} from "../src";
import fixture from "./fixtures/candidate-approval.json";
import correctionFixture from "./fixtures/correction-approval.json";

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

  it("round-trips correction intent without accepting an arbitrary parent path", () => {
    expect(projectSchema.parse(correctionFixture.project)).toStrictEqual(
      correctionFixture.project
    );
    const input = approvalInputSchema.parse(correctionFixture.input);
    expect(input).toStrictEqual(correctionFixture.input);
    expect(
      approvalResultSchema.parse({ Ok: correctionFixture.approval })
    ).toStrictEqual({
      Ok: correctionFixture.approval,
    });
    expect(
      approvalResultSchema.parse({ Err: correctionFixture.errors[0] })
    ).toStrictEqual({
      Err: "CORRECTION_PARENT_INVALID",
    });
    expect(
      approvalInputSchema.safeParse({
        ...correctionFixture.input,
        correctionParent: {
          ...correctionFixture.input.correctionParent,
          imagePath: "revision.png",
        },
      }).success
    ).toBeFalsy();
  });
});
