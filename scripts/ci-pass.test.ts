import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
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
  DESKTOP: "true:success:success",
};

// WindowsApps can put a WSL launcher ahead of Git Bash on PATH.
function workflowShell() {
  if (process.platform === "win32") {
    const git = Bun.which("git");
    if (git !== null) {
      const bash = path.resolve(path.dirname(git), "../bin/bash.exe");
      if (existsSync(bash)) {
        return bash;
      }
    }
  }
  return "bash";
}

const shell = workflowShell();

/** Runs the shell from the workflow itself, so the test cannot drift from it. */
function passes(results: Partial<typeof passing>) {
  const { exitCode } = Bun.spawnSync([shell, "-c", ciPass.steps[0].run], {
    env: { ...passing, ...results },
    stderr: "ignore",
  });
  return exitCode === 0;
}

describe("ci-pass", () => {
  test("waits for the Linux and macOS desktop jobs", () => {
    expect(ciPass.needs).toContain("desktop-e2e");
    expect(ciPass.needs).toContain("package-smoke");
  });

  test.each([
    "true:success:success",
    // GitHub had no macOS runner, but the Electron tests passed on Linux.
    "true:success:abandoned",
    // The change does not touch the desktop app.
    "false:skipped:skipped",
  ])("accepts %s", (result) => {
    expect(passes({ DESKTOP: result })).toBe(true);
  });

  test.each([
    // A macOS job that ran and failed still blocks.
    "true:success:failure",
    "true:success:cancelled",
    "true:success:skipped",
    "true:success:unknown",
    "true:success:",
    // Without the Linux result nothing proves the desktop app works.
    "true:failure:success",
    "true:failure:abandoned",
    "true:cancelled:abandoned",
    "true:skipped:abandoned",
    "true:abandoned:abandoned",
    "true:abandoned:success",
    "true::",
    "false:success:abandoned",
    // An empty scope means the changes job gave no answer.
    ":skipped:skipped",
    "::",
  ])("rejects %s", (result) => {
    expect(passes({ DESKTOP: result })).toBe(false);
  });

  test.each([{ EVENT: "workflow_dispatch" }, { FORCE_PACKAGE: "true" }])(
    "needs the macOS result for a manual or release run: %o",
    (run) => {
      expect(passes({ ...run, DESKTOP: "true:success:abandoned" })).toBe(false);
      expect(passes({ ...run, DESKTOP: "true:success:success" })).toBe(true);
    }
  );

  test("rejects a failed scope check", () => {
    expect(passes({ CHANGES: "failure" })).toBe(false);
  });
});
