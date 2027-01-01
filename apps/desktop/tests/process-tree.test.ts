import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";

import { describe, expect, it } from "vitest";

import { running, taskkillSurvivors, terminateTree } from "./process-tree";

// Recorded from a loaded Windows run: the main process and the shell were
// stopped, while two children had already ended by themselves.
const childrenEnded = [
  "ERROR: The process with PID 32124 (child process of PID 31796) could not be terminated.",
  "Reason: Görevin çalışan örneği yok.",
  "ERROR: The process with PID 34724 (child process of PID 31796) could not be terminated.",
  "Reason: Görevin çalışan örneği yok.",
  "",
].join("\r\n");
const nothing = () => false;

describe("stopping a process tree", () => {
  it("accepts a failing taskkill status once the whole tree is gone", () => {
    for (const status of [128, 255]) {
      expect(
        taskkillSurvivors(36_988, { status, stderr: childrenEnded }, nothing)
      ).toStrictEqual([]);
    }
    expect(
      taskkillSurvivors(
        36_756,
        { status: 128, stderr: 'ERROR: The process "36756" not found.\r\n' },
        nothing
      )
    ).toStrictEqual([]);
  });

  it("reports a child or the shell that is still running", () => {
    const result = { status: 255, stderr: childrenEnded };
    expect(
      taskkillSurvivors(36_988, result, (pid) => pid === 34_724)
    ).toStrictEqual([34_724]);
    expect(
      taskkillSurvivors(36_988, result, (pid) => pid === 36_988)
    ).toStrictEqual([36_988]);
  });

  it("does not mistake the living parent of a stopped process for a survivor", () => {
    const stderr =
      "ERROR: The process with PID 36988 (child process of PID 28928) could not be terminated.";
    expect(
      taskkillSurvivors(
        36_988,
        { status: 128, stderr },
        (pid) => pid === 28_928
      )
    ).toStrictEqual([]);
  });

  it("does not call a timed out or silent taskkill a success", () => {
    expect(
      taskkillSurvivors(1, { status: null, stderr: childrenEnded }, nothing)
    ).toBeNull();
    expect(taskkillSurvivors(1, { status: 1, stderr: "" }, nothing)).toBeNull();
    expect(
      taskkillSurvivors(1, { status: 1, stderr: childrenEnded }, nothing)
    ).toBeNull();
  });

  it.runIf(process.platform === "win32")(
    "accepts a tree that ended before Node reported its exit",
    async () => {
      const child = spawn(
        process.execPath,
        ["-e", "setInterval(() => {}, 1000)"],
        { windowsHide: true, stdio: "ignore" }
      );
      await once(child, "spawn");
      const pid = child.pid ?? 0;
      const first = spawnSync(
        "taskkill.exe",
        ["/PID", String(pid), "/T", "/F"],
        {
          windowsHide: true,
        }
      );
      expect(first.status).toBe(0);
      // The blocked event loop has not seen the exit, as during a slow close.
      expect(child.exitCode).toBeNull();
      expect(running(pid)).toBeFalsy();
      expect(() => {
        terminateTree(child);
      }).not.toThrow();
      await once(child, "exit");
    }
  );
});
