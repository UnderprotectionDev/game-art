import { spawnSync } from "node:child_process";
import type { ChildProcess } from "node:child_process";

export function running(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // Only a missing process proves an exit. A denied probe does not.
    return !(
      error instanceof Error &&
      "code" in error &&
      error.code === "ESRCH"
    );
  }
}

interface TaskkillResult {
  status: number | null;
  stderr: string;
}

/**
 * taskkill lists the tree first and stops it afterwards. It exits with 128 or
 * 255 when a listed process ends by itself in between, although nothing is
 * left. Its messages are localized, so only the PID leading each line counts.
 * Returns the PIDs still running, or null when the result does not tell.
 */
export function taskkillSurvivors(
  root: number,
  { status, stderr }: TaskkillResult,
  isRunning = running
): number[] | null {
  if (status === 0) {
    return [];
  }
  const reported = stderr
    .split(/\r?\n/u)
    .flatMap((line) => /^\D*(?<pid>\d+)/u.exec(line)?.groups?.pid ?? [])
    .map(Number);
  if ((status !== 128 && status !== 255) || reported.length === 0) {
    return null;
  }
  return [...new Set([root, ...reported])].filter((pid) => isRunning(pid));
}

// Playwright launches Electron through a shell on Windows. Killing just
// the shell leaves the application and its utility processes running.
export function terminateTree(child: ChildProcess) {
  if (
    child.exitCode !== null ||
    child.signalCode !== null ||
    child.pid === undefined
  ) {
    return;
  }
  if (process.platform !== "win32") {
    child.kill("SIGKILL");
    return;
  }
  const result = spawnSync(
    "taskkill.exe",
    ["/PID", String(child.pid), "/T", "/F"],
    { windowsHide: true, timeout: 5000, encoding: "latin1" }
  );
  const survivors = taskkillSurvivors(child.pid, result);
  if (survivors === null || survivors.length > 0) {
    throw new Error(
      `Could not stop the Electron test process tree (status ${result.status}, signal ${result.signal}, error ${result.error?.message ?? "none"}, still running ${survivors?.join(", ") ?? "unknown"})`
    );
  }
}
