import { describe, expect, it } from "vitest";

import { codexLoginStatusSchema } from "../src";
import examples from "./fixtures/codex-login.json";

describe("Codex login contract", () => {
  it("parses shared Rust and TypeScript lifecycle states", () => {
    for (const example of examples) {
      expect(codexLoginStatusSchema.parse(example)).toBe(example);
    }
  });

  it("does not expose provider URL, login ID or credentials", () => {
    expect(
      codexLoginStatusSchema.safeParse({
        status: "pending",
        authUrl: "https://auth.openai.com/oauth/authorize?state=fixture",
        loginId: "fixture",
      }).success
    ).toBeFalsy();
  });
});
