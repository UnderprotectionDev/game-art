import { expect, test as base } from "@playwright/test";
import type { ElectronApplication, TestInfo } from "@playwright/test";

const closeFailures = new WeakMap<TestInfo, string[]>();

export const test = base.extend<{ reportElectronCleanup: undefined }>({
  reportElectronCleanup: [
    // oxlint-disable-next-line eslint/no-empty-pattern -- Playwright fixtures declare their dependencies with an object pattern.
    async ({}, use, info) => {
      await use(undefined);
      // Fixture teardown runs after Playwright records a thrown test error.
      const failures = closeFailures.get(info);
      if (failures !== undefined) {
        expect.soft(failures, "Electron cleanup failed").toEqual([]);
      }
    },
    { auto: true },
  ],
});

export async function closeApp(app: ElectronApplication) {
  const child = app.process();
  const failures: string[] = [];
  const deadline = setTimeout(() => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill("SIGKILL");
      failures.push("Electron did not exit within 10 seconds. Sent SIGKILL.");
    }
  }, 10_000);
  try {
    await app.close();
  } catch (error) {
    failures.push(`Could not close Electron: ${String(error)}`);
  } finally {
    clearTimeout(deadline);
  }
  if (failures.length > 0) {
    const info = test.info();
    closeFailures.set(info, [...(closeFailures.get(info) ?? []), ...failures]);
  }
}
