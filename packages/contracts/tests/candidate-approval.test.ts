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

  it("validates the Asset name and carries the operation ID", () => {
    const operationId = "44444444-4444-4444-8444-444444444444";
    expect(
      approvalInputSchema.parse({
        ...fixture.input,
        name: "  Lantern keeper  ",
        operationId,
      })
    ).toMatchObject({ name: "Lantern keeper", operationId });
    expect(
      approvalInputSchema.safeParse({ ...fixture.input, name: "🦉".repeat(80) })
        .success
    ).toBeTruthy();
    for (const name of ["", "   ", "x".repeat(81), "🦉".repeat(81), "a\nb"]) {
      expect(
        approvalInputSchema.safeParse({ ...fixture.input, name }).success
      ).toBeFalsy();
    }
    expect(
      approvalInputSchema.safeParse({ ...fixture.input, operationId: "log" })
        .success
    ).toBeFalsy();
    expect(approvalResultSchema.parse({ Err: "NAME_REQUIRED" })).toStrictEqual({
      Err: "NAME_REQUIRED",
    });
  });

  it("accepts the Library's tag limits and no tags at all", () => {
    const tags = Array.from({ length: 32 }, (_, index) => `tag ${index}`);
    expect(approvalInputSchema.parse({ ...fixture.input, tags })).toStrictEqual(
      { ...fixture.input, tags }
    );
    expect(approvalInputSchema.parse(fixture.input)).not.toHaveProperty("tags");
    for (const invalid of [
      [...tags, "one more"],
      ["x".repeat(49)],
      ["  "],
      ["a\nb"],
    ]) {
      expect(
        approvalInputSchema.safeParse({ ...fixture.input, tags: invalid })
          .success
      ).toBeFalsy();
    }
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
