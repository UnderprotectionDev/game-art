import { existsSync } from "node:fs";

const rendererFeatures = "apps/desktop/src/renderer/features/";
const desktopTests = "apps/desktop/tests/";

const suitesByFeature = new Map<string, readonly string[]>([
  [
    "generation",
    [
      "approval-visual",
      "generation-jobs",
      "jobs-visual",
      "job-cancellation",
      "connection-surface",
    ],
  ],
  [
    "editor",
    [
      "background",
      "color-variant",
      "correction-approval",
      "draft-navigation",
      "editor-save-lock",
      "editor-settings",
      "editor-visual",
      "generation-jobs",
      "jobs-visual",
      "manual-cleanup",
      "offline-local-work",
      "palette-lock",
      "palette-remap",
      "pixel-grid",
      "png-export",
    ],
  ],
]);

/** An empty selection runs the full suite when dependencies are uncertain. */
export function affectedDesktopTests(
  paths: readonly string[],
  exists: (path: string) => boolean = existsSync
): string[] {
  const tests = new Set<string>();
  for (const path of paths) {
    if (path.endsWith(".md")) {
      continue;
    }
    if (path.startsWith(desktopTests) && path.endsWith(".e2e.test.ts")) {
      if (!exists(path)) {
        return [];
      }
      tests.add(path);
      continue;
    }
    const feature = path.startsWith(rendererFeatures)
      ? path.slice(rendererFeatures.length).split("/")[0]
      : undefined;
    const suites =
      feature === undefined ? undefined : suitesByFeature.get(feature);
    if (suites === undefined) {
      return [];
    }
    for (const suite of suites) {
      tests.add(`${desktopTests}${suite}.e2e.test.ts`);
    }
  }
  return [...tests].toSorted();
}

function changedPaths(args: string[]): string[] {
  const git = Bun.spawnSync(["git", ...args], { stderr: "inherit" });
  if (git.exitCode !== 0) {
    throw new Error("Could not read changed files from Git.");
  }
  return git.stdout.toString().split("\0").filter(Boolean);
}

if (import.meta.main) {
  const paths = [
    ...changedPaths(["diff", "--name-only", "--no-renames", "-z", "HEAD"]),
    ...changedPaths(["ls-files", "--others", "--exclude-standard", "-z"]),
  ];
  const tests = affectedDesktopTests(paths);
  console.log(
    tests.length === 0
      ? "Running the full Electron test suite."
      : `Selected Electron tests:\n${tests.join("\n")}`
  );
  const result = Bun.spawnSync(
    [
      process.execPath,
      "run",
      "test:electron",
      ...tests,
      ...process.argv.slice(2),
    ],
    { stdin: "inherit", stdout: "inherit", stderr: "inherit" }
  );
  process.exitCode = result.exitCode;
}
