import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";

import { YAML } from "bun";
import { z } from "zod";

const workflow = z
  .object({
    jobs: z.object({
      "ci-pass": z.object({
        needs: z.array(z.string()),
        steps: z.tuple([z.object({ run: z.string() })]),
      }),
    }),
  })
  .parse(
    YAML.parse(
      readFileSync(
        path.join(import.meta.dir, "../.github/workflows/ci.yml"),
        "utf-8"
      )
    )
  );
const ciPass = workflow.jobs["ci-pass"];

const passing = {
  CHANGES: "success",
  QUALITY: "success",
  AUDIT: "success",
  ACCESSIBILITY: "success",
  COVERAGE: "success",
  COVERAGE_REPORT: "success",
  MIGRATIONS: "success",
  JOB_RECOVERY: "success",
  PIXEL_REGRESSION: "success",
  PIXELS_CHANGED: "true",
  RECOVERY_CHANGED: "true",
  EVENT: "pull_request",
  FORCE_PACKAGE: "",
  MACOS: "true:success:skipped:skipped",
};

/** Runs the shell from the workflow itself, so the test cannot drift from it. */
function passes(results: Partial<typeof passing>) {
  const { exitCode } = Bun.spawnSync(["bash", "-c", ciPass.steps[0].run], {
    env: { ...passing, ...results },
    stderr: "ignore",
  });
  return exitCode === 0;
}

describe("ci-pass", () => {
  test("waits for every macOS runner request", () => {
    for (const job of ["package-smoke", "package-smoke-2", "package-smoke-3"]) {
      expect(ciPass.needs).toContain(job);
    }
  });

  test.each([
    "true:success:skipped:skipped",
    "true:abandoned:success:skipped",
    "true:abandoned:abandoned:success",
    // The change does not need macOS.
    "false:skipped:skipped:skipped",
  ])("accepts %s", (result) => {
    expect(passes({ MACOS: result })).toBe(true);
  });

  test.each([
    "true:skipped:skipped:skipped",
    "true:failure:skipped:skipped",
    "true:cancelled:skipped:skipped",
    "true:abandoned:skipped:skipped",
    "true:abandoned:failure:skipped",
    "true:abandoned:cancelled:skipped",
    "true:abandoned:abandoned:abandoned",
    "true:abandoned:abandoned:skipped",
    // A failure stays a failure even if a later request would succeed.
    "true:failure:success:skipped",
    "true:abandoned:failure:success",
    "true:cancelled:success:skipped",
    "true:unknown:success:skipped",
    "true:::",
    // An empty scope means the changes job gave no answer.
    ":skipped:skipped:skipped",
    ":::",
  ])("rejects %s", (result) => {
    expect(passes({ MACOS: result })).toBe(false);
  });

  test("rejects a failed scope check", () => {
    expect(passes({ CHANGES: "failure" })).toBe(false);
  });
});
