import { rmSync } from "node:fs";

import { expect } from "@playwright/test";

import { launchApp } from "../../../.claude/skills/verify-gameartcraft/harness";
import { stopApp, test } from "./close-app";
import { running } from "./process-tree";

/** Windows can hold files briefly after a process was stopped. */
const discard = (root: string) => {
  rmSync(root, { recursive: true, force: true, maxRetries: 10 });
};

/** A killed process keeps its PID until the system has reaped it. */
const expectStopped = async (pid: number) => {
  await expect.poll(() => running(pid)).toBe(false);
};

const timedOut = "Electron did not exit within 10 seconds.";

test("a normal close reports nothing", async () => {
  const { app, root } = await launchApp();
  expect(await stopApp(app)).toEqual([]);
  discard(root);
});

test("a blocked quit is reported once and its process tree is stopped", async () => {
  const { app, root } = await launchApp();
  const main = await app.evaluate(({ app: instance }) => {
    instance.prependListener("before-quit", (event: Electron.Event) => {
      event.preventDefault();
    });
    return process.pid;
  });
  expect(await stopApp(app)).toEqual([
    `Could not close Electron: Error: ${timedOut} The application did not finish quitting.`,
  ]);
  await expectStopped(main);
  discard(root);
});

test("a process that hangs after quitting is still reported", async () => {
  const { app, root } = await launchApp();
  const main = await app.evaluate(() => {
    process.once("exit", () => {
      // Holds the process in its last stage, as a starved Windows teardown does.
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20_000);
    });
    return process.pid;
  });
  const failures = await stopApp(app);
  expect(failures).toHaveLength(1);
  expect(failures[0]).toContain(timedOut);
  expect(failures[0]).toMatch(
    /The application finished quitting after \d+ ms, but its process was still ending\.$/u
  );
  await expectStopped(main);
  discard(root);
});
