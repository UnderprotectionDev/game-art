import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import { _electron as electron, expect } from "@playwright/test";
import type { ElectronApplication, Page } from "@playwright/test";

import { closeApp, terminateTestApp, test } from "./close-app";
import { offlineCodexEnvironment } from "./offline-codex-environment";
import { crashWorker, trackWorkerForks } from "./worker-fault";

const packaged = process.env.PACKAGED_SMOKE === "1";
const retry = (page: Page) =>
  page.getByRole("button", { name: "Retry connection" });
const unavailable = (page: Page) =>
  page.getByRole("dialog", { name: "Local worker unavailable" });
const version = (page: Page) =>
  page.getByTitle("Application: 0.1.0 · Core: 0.1.0");
const ready = async (page: Page) => {
  await expect(version(page)).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(".core-connection")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Create project", exact: true })
  ).toBeEnabled();
};

async function withWorkerTracking(
  startupFailure: boolean,
  run: (
    app: ElectronApplication,
    page: Page,
    flag: string,
    forks: () => number[]
  ) => Promise<void>
) {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const folder = test.info().outputDir;
  mkdirSync(folder, { recursive: true });
  const env = offlineCodexEnvironment(resolve(folder, "codex-bin"));
  const flag = resolve(folder, "break-worker");
  const log = resolve(folder, "forks.txt");
  writeFileSync(log, "");
  const preload = resolve(folder, "worker-fault.cjs");
  if (startupFailure) {
    writeFileSync(flag, "");
    writeFileSync(
      preload,
      `(${trackWorkerForks.toString()})(require("electron"), ${JSON.stringify({ flag, log })});\n`
    );
  }
  const userData = `--user-data-dir=${resolve(folder, "user-data")}`;
  const app = await electron.launch(
    packaged
      ? {
          env,
          args: [userData],
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : {
          env,
          executablePath: electronPath,
          args: [...(startupFailure ? ["-r", preload] : []), desktop, userData],
        }
  );
  const child = app.process();
  let completed = false;
  try {
    const page = await app.firstWindow();
    if (!startupFailure) {
      await ready(page);
      await app.evaluate(trackWorkerForks, { flag, log });
    }
    await run(app, page, flag, () =>
      readFileSync(log, "utf-8").trim().split("\n").filter(Boolean).map(Number)
    );
    completed = true;
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      if (completed) {
        await closeApp(app);
      } else {
        // Failed assertions can leave a quit confirmation waiting for input.
        terminateTestApp(child);
      }
    }
  }
}

function expectBackoff(forks: number[]) {
  const gaps = forks.slice(1).map((time, index) => time - forks[index]);
  expect(gaps).toHaveLength(4);
  // The renderer requests one connection when it loads. That request skips
  // whichever delay is pending, and a slow load can reach a later one.
  const shortened = [250, 500, 1000, 2000].filter(
    (minimum, index) => gaps[index] < minimum - 15
  );
  expect(
    shortened.length,
    `only one restart may skip its delay, gaps: ${gaps.join(", ")} ms`
  ).toBeLessThanOrEqual(1);
}

test("startup failures back off and stop, and Retry gets one attempt until ready", async () => {
  test.skip(
    packaged,
    "The startup fault uses the development Electron -r flag"
  );

  await withWorkerTracking(true, async (_app, page, flag, forks) => {
    await expect(
      unavailable(page),
      "automatic retries should end in a visible failure"
    ).toBeVisible({ timeout: 10_000 });
    expectBackoff(forks());
    // A full maximum backoff interval distinguishes a stop from a pending retry.
    await delay(2150);
    expect(forks()).toHaveLength(5);

    await retry(page).click();
    await expect.poll(() => forks().length).toBe(6);
    await expect(unavailable(page)).toBeVisible();
    await delay(2150);
    expect(forks()).toHaveLength(6);

    rmSync(flag);
    await retry(page).click();
    await ready(page);
    expect(forks()).toHaveLength(7);
  });
});

test("failure after connection stops reconnecting and Retry recovers", async () => {
  await withWorkerTracking(false, async (app, page, flag, forks) => {
    const alerts = await page.evaluateHandle(() => {
      const seen: string[] = [];
      new MutationObserver(() => {
        const alert = document.querySelector('.core-connection [role="alert"]');
        const state = alert === null ? "waiting" : "failed";
        if (seen.at(-1) !== state) {
          seen.push(state);
        }
      }).observe(document.body, {
        attributes: true,
        childList: true,
        subtree: true,
      });
      return seen;
    });
    writeFileSync(flag, "");
    await crashWorker(app);
    await expect.poll(() => forks().length, { timeout: 10_000 }).toBe(4);
    await expect(unavailable(page)).toBeVisible();
    // An attempt that ends must not flash the failure while retries remain.
    expect(await alerts.jsonValue()).toEqual(["waiting", "failed"]);
    await expect(
      page.getByText(/Reconnecting|Wait for the worker/u)
    ).toHaveCount(0);
    await expect(
      page.locator(".workbench-statusbar").getByText("Worker unavailable")
    ).toBeVisible();
    await expect(page.locator(".core-workspace")).toHaveAttribute("inert", "");

    await page.reload();
    await expect(unavailable(page)).toBeVisible();
    expect(forks()).toHaveLength(5);

    rmSync(flag);
    await retry(page).click();
    await ready(page);
  });
});

test("isolated crashes keep recovering automatically after successful connections", async () => {
  await withWorkerTracking(false, async (app, page, _flag, forks) => {
    /* oxlint-disable eslint/no-await-in-loop -- Each crash must follow a successful connection. */
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      const started = Date.now();
      await crashWorker(app);
      await expect.poll(() => forks().length).toBe(attempt);
      expect(forks()[attempt - 1] - started).toBeGreaterThanOrEqual(235);
      await ready(page);
    }
    /* oxlint-enable eslint/no-await-in-loop */
  });
});

test("Quit completes through the confirmation with an unavailable worker", async () => {
  await withWorkerTracking(false, async (app, page, flag) => {
    writeFileSync(flag, "");
    await crashWorker(app);
    await expect(unavailable(page)).toBeVisible({ timeout: 10_000 });
    const child = app.process();
    await app.evaluate(({ app: electronApp }) => {
      electronApp.quit();
    });
    const dialog = page.getByRole("alertdialog", {
      name: "Quit GameArtCraft?",
    });
    await expect(
      dialog.getByRole("button", { name: "Keep working" })
    ).toBeFocused();
    const closed = app.waitForEvent("close");
    await dialog.getByRole("button", { name: "Stop jobs and quit" }).click();
    await closed;
    await expect.poll(() => child.exitCode).toBe(0);
  });
});
