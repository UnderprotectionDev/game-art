import { spawnSync } from "node:child_process";

import { expect, test as base } from "@playwright/test";
import type { ElectronApplication, TestInfo } from "@playwright/test";

const closeFailures = new WeakMap<TestInfo, string[]>();

// A journey may fail before its session (and close callback) reaches the caller.
const launched = new WeakMap<TestInfo, Set<ElectronApplication>>();

export function trackApp(app: ElectronApplication) {
  const info = base.info();
  const apps = launched.get(info) ?? new Set<ElectronApplication>();
  launched.set(info, apps);
  apps.add(app);
  app.once("close", () => apps.delete(app));
}

// Playwright launches Electron through a shell on Windows. Killing just
// the shell leaves the application and its utility processes running.
function terminateTree(child: ReturnType<ElectronApplication["process"]>) {
  if (
    child.exitCode !== null ||
    child.signalCode !== null ||
    child.pid === undefined
  ) {
    return;
  }
  if (process.platform === "win32") {
    const result = spawnSync(
      "taskkill.exe",
      ["/PID", String(child.pid), "/T", "/F"],
      { windowsHide: true, timeout: 5000 }
    );
    if (result.status !== 0) {
      throw new Error(
        `Could not stop the Electron test process tree (status ${result.status}, signal ${result.signal}, error ${result.error?.message ?? "none"})`
      );
    }
  } else {
    child.kill("SIGKILL");
  }
}

function recordCleanupFailures(failures: string[]) {
  const info = base.info();
  closeFailures.set(info, [...(closeFailures.get(info) ?? []), ...failures]);
}

// Preserve the failed assertion when cleanup in a finally block also fails.
export function terminateTestApp(
  child: ReturnType<ElectronApplication["process"]>
) {
  try {
    terminateTree(child);
    return true;
  } catch (error) {
    recordCleanupFailures([String(error)]);
    return false;
  }
}

export async function closeApp(app: ElectronApplication) {
  launched.get(base.info())?.delete(app);
  const child = app.process();
  const failures: string[] = [];
  const deadline = setTimeout(() => {
    if (child.exitCode === null && child.signalCode === null) {
      failures.push("Electron did not exit within 10 seconds.");
      try {
        terminateTree(child);
      } catch (error) {
        failures.push(String(error));
      }
    }
  }, 10_000);
  try {
    await app.close();
  } catch (error) {
    failures.push(`Could not close Electron: ${String(error)}`);
    if (failures.length === 1) {
      terminateTestApp(child);
    }
  } finally {
    clearTimeout(deadline);
  }
  if (failures.length > 0) {
    recordCleanupFailures(failures);
  }
}

export const test = base.extend<{ reportElectronCleanup: undefined }>({
  reportElectronCleanup: [
    // oxlint-disable-next-line eslint/no-empty-pattern -- Playwright fixtures declare their dependencies with an object pattern.
    async ({}, use, info) => {
      await use(undefined);
      await Promise.all(Array.from(launched.get(info) ?? [], closeApp));
      // Fixture teardown runs after Playwright records a thrown test error.
      const failures = closeFailures.get(info);
      if (failures !== undefined) {
        expect.soft(failures, "Electron cleanup failed").toEqual([]);
      }
    },
    { auto: true },
  ],
});
