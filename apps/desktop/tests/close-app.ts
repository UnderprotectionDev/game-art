import { spawn } from "node:child_process";
import { constants, setPriority } from "node:os";
import { parse } from "node:path";

import { expect, test as base } from "@playwright/test";
import type { ElectronApplication, TestInfo } from "@playwright/test";

import { removeCompiledProviders } from "./offline-codex-environment";
import { terminateTree } from "./process-tree";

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

const quitMarker = "gac-test-quit-finished";

interface AppProcesses {
  name: string;
  pids: number[];
  observedAt: number;
}

/**
 * A Windows process ends only after each of its threads has run once more.
 * Chromium and GPU drivers keep threads at priority 1 and 4, so on a busy CPU
 * every one of them waits seconds for its turn. This raises only threads that
 * are ready to run. A process that hangs stays up even with CPU time, so
 * the deadline still reports it. Raising the process priority class instead
 * would leave these threads where they are.
 */
function raiseStarvedThreads({ name, pids, observedAt }: AppProcesses) {
  const script = `
$until = [DateTime]::UtcNow.AddSeconds(10)
$observed = [DateTimeOffset]::FromUnixTimeMilliseconds(${observedAt}).UtcDateTime
do {
  $left = [Diagnostics.Process]::GetProcessesByName('${name.replaceAll("'", "''")}') | Where-Object {
    @(${pids.join(",")}) -contains $_.Id -and $_.StartTime.ToUniversalTime() -le $observed
  }
  foreach ($thread in $left.Threads) {
    try {
      if ($thread.ThreadState -eq 'Ready' -and $thread.BasePriority -lt 8) { $thread.PriorityLevel = 'AboveNormal' }
    } catch {} # The thread has ended.
  }
  Start-Sleep -Milliseconds 100
} while ($left -and [DateTime]::UtcNow -lt $until)`;
  const helper = spawn(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { windowsHide: true, stdio: "ignore" }
  );
  // Without the helper the close only stays slow, and the deadline reports it.
  helper.on("error", (error) => {
    console.warn("Could not raise starved threads", error.message);
  });
  try {
    if (helper.pid !== undefined) {
      setPriority(helper.pid, constants.priority.PRIORITY_ABOVE_NORMAL);
    }
  } catch {
    // The helper still works at normal priority.
  }
  return helper;
}

/**
 * Closes the app and returns what went wrong. After Electron finishes quitting,
 * Windows still has to run down its processes. When that takes long, starved
 * threads get their turn. A failure names the stage that was reached.
 */
export async function stopApp(app: ElectronApplication): Promise<string[]> {
  launched.get(base.info())?.delete(app);
  const child = app.process();
  const failures: string[] = [];
  const started = performance.now();
  let quitAfter: number | undefined;
  let processes: AppProcesses | undefined;
  let helper: ReturnType<typeof raiseStarvedThreads> | undefined;
  let helperTimer: NodeJS.Timeout | undefined;
  const onOutput = (data: Buffer) => {
    if (quitAfter !== undefined || !data.toString().includes(quitMarker)) {
      return;
    }
    quitAfter = Math.round(performance.now() - started);
    if (process.platform === "win32" && processes !== undefined) {
      const starved = processes;
      // An unhindered close takes well under a second from here.
      helperTimer = setTimeout(() => {
        helper = raiseStarvedThreads(starved);
      }, 1500);
    }
  };
  child.stdout?.on("data", onOutput);
  const close = async () => {
    // Playwright drops its main-process connection once it asks for the quit,
    // so only the output can still tell that Electron reached its end.
    const main = await app
      .evaluate(({ app: electron }, marker) => {
        process.prependOnceListener("exit", () => {
          process.getBuiltinModule("node:fs").writeSync(1, `${marker}\n`);
        });
        return {
          executable: process.execPath,
          pids: electron.getAppMetrics().map(({ pid }) => pid),
        };
      }, quitMarker)
      .catch(() => null);
    if (main !== null) {
      processes = {
        name: parse(main.executable).name,
        pids: main.pids,
        observedAt: Date.now(),
      };
    }
    await app.close();
  };
  // A failed taskkill can leave Playwright's close promise pending forever.
  // Bound teardown even when the Windows process tree cannot be stopped.
  const deadline = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    const stage =
      quitAfter === undefined
        ? "The application did not finish quitting."
        : `The application finished quitting after ${quitAfter} ms, but its process was still ending.`;
    deadline.reject(
      new Error(`Electron did not exit within 10 seconds. ${stage}`)
    );
  }, 10_000);
  try {
    await Promise.race([close(), deadline.promise]);
  } catch (error) {
    failures.push(`Could not close Electron: ${String(error)}`);
    try {
      terminateTree(child);
    } catch (terminationError) {
      failures.push(String(terminationError));
    }
  } finally {
    clearTimeout(timer);
    clearTimeout(helperTimer);
    helper?.kill();
    child.stdout?.off("data", onOutput);
  }
  return failures;
}

export async function closeApp(app: ElectronApplication) {
  const failures = await stopApp(app);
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
      if (failures === undefined) {
        removeCompiledProviders(info);
      } else {
        expect.soft(failures, "Electron cleanup failed").toEqual([]);
      }
    },
    { auto: true },
  ],
});
