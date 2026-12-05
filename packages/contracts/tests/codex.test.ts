import { describe, expect, it } from "vitest";

import { codexDiagnosisSchema } from "../src";
import examples from "./fixtures/codex-diagnostics.json";

describe("Codex diagnostic contract", () => {
  it("parses the shared Rust and TypeScript examples", () => {
    for (const example of examples) {
      expect(codexDiagnosisSchema.parse(example)).toStrictEqual(example);
    }
  });

  it("rejects unknown image tool states and non-boolean capability values", () => {
    expect(
      codexDiagnosisSchema.safeParse({
        ...examples[0],
        imageToolStatus: "ready",
      }).success
    ).toBeFalsy();
    expect(
      codexDiagnosisSchema.safeParse({
        ...examples[0],
        imageGenerationCapability: "true",
      }).success
    ).toBeFalsy();
  });

  it("rejects unsupported status and auth data", () => {
    expect(
      codexDiagnosisSchema.safeParse({
        ...examples[0],
        status: "futureProtocol",
      }).success
    ).toBeFalsy();
    expect(
      codexDiagnosisSchema.safeParse({
        ...examples[0],
        token: "synthetic-secret",
      }).success
    ).toBeFalsy();
  });
});
