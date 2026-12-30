import { describe, expect, it } from "vitest";

import { jobErrorSchema, jobSchema, startJobInputSchema } from "../src";
import jobs from "./fixtures/jobs.json";
import fixture from "./fixtures/ui-kit-generation.json";

describe("UI Kit generation on the Jobs route", () => {
  it("retains the panel's kit and piece selection in saved requests", () => {
    expect(startJobInputSchema.parse(fixture.panel)).toStrictEqual(
      fixture.panel
    );
    const saved = { ...jobs.job, request: fixture.panel };
    expect(jobSchema.parse(saved)).toStrictEqual(saved);
  });

  it("accepts a targeted state with an approved Revision identity", () => {
    const { panel } = fixture;
    const waiting = {
      ...panel,
      referenceRevisionId: jobs.referenceInput.referenceRevisionId,
      uiKit: { ...panel.uiKit, piece: "waiting" },
    };
    expect(startJobInputSchema.parse(waiting)).toStrictEqual(waiting);
  });

  it("rejects incompatible panel inputs before they reach the worker", () => {
    for (const change of fixture.invalidOverrides) {
      const request = { ...fixture.panel, ...change };
      expect(startJobInputSchema.safeParse(request).success).toBeFalsy();
    }
    expect(jobErrorSchema.parse("INVALID_REQUEST")).toBe("INVALID_REQUEST");
  });
});
