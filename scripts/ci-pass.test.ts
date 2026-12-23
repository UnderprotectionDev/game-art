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
  MACOS_1: "true:success:skipped",
  MACOS_2: "true:success:skipped",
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
  test("waits for both macOS parts and their second requests", () => {
    for (const job of [
      "macos-1",
      "macos-1-retry",
      "macos-2",
      "macos-2-retry",
    ]) {
      expect(ciPass.needs).toContain(job);
    }
  });

  test("accepts each required part that succeeded on some runner", () => {
    expect(passes({})).toBe(true);
    expect(passes({ MACOS_1: "true:abandoned:success" })).toBe(true);
    expect(passes({ MACOS_2: "true:abandoned:success" })).toBe(true);
  });

  test("accepts a skipped part only when the change does not need it", () => {
    expect(passes({ MACOS_1: "false:skipped:skipped" })).toBe(true);
    expect(
      passes({
        MACOS_1: "false:skipped:skipped",
        MACOS_2: "false:skipped:skipped",
      })
    ).toBe(true);
    expect(passes({ MACOS_1: "true:skipped:skipped" })).toBe(false);
  });

  test.each([
    "true:failure:skipped",
    "true:cancelled:skipped",
    "true:abandoned:skipped",
    "true:abandoned:abandoned",
    "true:abandoned:failure",
    "true:abandoned:cancelled",
    // A failure stays a failure even if a later run would succeed.
    "true:failure:success",
    "true:cancelled:success",
    "true:unknown:success",
    "true::",
    // An empty scope means the changes job gave no answer.
    ":skipped:skipped",
    "::",
  ])("rejects %s for either part", (result) => {
    expect(passes({ MACOS_1: result })).toBe(false);
    expect(passes({ MACOS_2: result })).toBe(false);
  });

  test("rejects a failed scope check", () => {
    expect(passes({ CHANGES: "failure" })).toBe(false);
  });
});
