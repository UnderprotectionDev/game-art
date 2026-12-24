import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import {
  crashWorker,
  trackWorkerForks,
} from "../../../../apps/desktop/tests/worker-fault";
import { activate, launchApp, test } from "../harness";

test("retry an unavailable local worker and reopen the saved project", async () => {
  const session = await launchApp();
  const { app, page, projectFolder, root } = session;
  const flag = resolve(root, "break-worker");
  try {
    const name = "Worker recovery";
    const manifest = resolve(projectFolder, "gameartcraft.json");

    await activate(
      page.getByRole("button", { name: "Create project", exact: true })
    );
    await page.getByRole("textbox", { name: "Project name" }).fill(name);
    await session.pickPath(projectFolder);
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    const saved = readFileSync(manifest);

    await app.evaluate(trackWorkerForks, {
      flag,
      log: resolve(root, "forks.txt"),
    });
    writeFileSync(flag, "");
    await crashWorker(app);

    const notice = page.getByRole("dialog", {
      name: "Local worker unavailable",
    });
    await expect(notice).toBeVisible({ timeout: 10_000 });
    await expect(page.locator(".core-workspace")).toHaveAttribute("inert", "");
    await expect(
      page.locator(".workbench-statusbar").getByText("Worker unavailable")
    ).toBeVisible();
    await session.capture("worker-unavailable");

    rmSync(flag);
    const retry = notice.getByRole("button", { name: "Retry connection" });
    await activate(retry);

    await expect(
      page.getByTitle("Application: 0.1.0 · Core: 0.1.0")
    ).toBeVisible();
    const open = page.getByRole("button", {
      name: "Open project…",
      exact: true,
    });
    await expect(open).toBeVisible();
    await session.capture("retry-connected");
    await session.pickPath(projectFolder);
    await activate(open);
    await expect(page.getByText(name, { exact: true })).toBeVisible();
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    expect(readFileSync(manifest)).toEqual(saved);
    await session.capture("project-recovered");
    session.note(
      "Retry connection restored the worker and the saved project reopened with write ownership. gameartcraft.json was byte-for-byte unchanged."
    );
  } finally {
    await session.close();
  }
});
