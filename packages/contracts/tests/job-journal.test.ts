import {
  journalSetAsideResultSchema,
  journalSetAsideSchema,
  journalStatusResultSchema,
  journalStatusSchema,
} from "@gameartcraft/contracts";
import { describe, expect, it } from "vitest";

import examples from "./fixtures/jobs.json";

describe("Job journal contract", () => {
  it("carries damaged job IDs or the reason generation is off", () => {
    for (const status of examples.journalStatuses) {
      expect(journalStatusSchema.parse(status)).toStrictEqual(status);
      expect(journalStatusResultSchema.parse({ Ok: status })).toStrictEqual({
        Ok: status,
      });
    }
    expect(
      journalStatusSchema.safeParse({ state: "unavailable" }).success
    ).toBeFalsy();
  });

  it("names the kept file, or null when nothing moved", () => {
    for (const result of [examples.journalSetAside, { keptFile: null }]) {
      expect(journalSetAsideSchema.parse(result)).toStrictEqual(result);
      expect(journalSetAsideResultSchema.parse({ Ok: result })).toStrictEqual({
        Ok: result,
      });
    }
    expect(
      journalSetAsideResultSchema.parse({ Err: "JOURNAL_UNAVAILABLE" })
    ).toStrictEqual({ Err: "JOURNAL_UNAVAILABLE" });
  });
});
