import {
  jobErrorSchema,
  usageLimitSchema,
  usageLimitResultSchema,
} from "@gameartcraft/contracts";
import { describe, expect, it } from "vitest";

import examples from "./fixtures/usage-limits.json";

describe("Generation usage limit contract", () => {
  it("retains verified reset timestamps or explicit absence and typed errors", () => {
    for (const status of examples.statuses) {
      expect(usageLimitSchema.parse(status)).toStrictEqual(status);
      expect(usageLimitResultSchema.parse({ Ok: status })).toStrictEqual({
        Ok: status,
      });
    }
    for (const error of examples.errors) {
      expect(jobErrorSchema.parse(error)).toBe(error);
      expect(usageLimitResultSchema.parse({ Err: error })).toStrictEqual({
        Err: error,
      });
    }
    expect(
      usageLimitSchema.safeParse({ state: "blocked" }).success
    ).toBeFalsy();
  });
});
