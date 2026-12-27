import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import {
  crashWorker,
  trackWorkerForks,
} from "../../../../apps/desktop/tests/worker-fault";
import { activate, launchApp, test } from "../harness";

test("renderer recovery reconnects to the open project", async () => {
  const session = await launchApp();
  const { app, page, projectFolder } = session;
  try {
    await activate(
      page.getByRole("button", { name: "Create project", exact: true })
    );
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Renderer recovery");
    await session.pickPath(projectFolder);
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    const writable = page.getByText("Writable", { exact: true });
    await expect(writable).toBeVisible();
    const manifest = resolve(projectFolder, "gameartcraft.json");
    const saved = readFileSync(manifest);
    await session.capture("before-renderer-exit");
    // First notice: OK. Second crash: Quit, then Keep working. Third: Reload.
    await session.answerMessages([0, 1, 0, 0]);
    const crash = async () => {
      await app.evaluate(async ({ BrowserWindow }) => {
        const window = BrowserWindow.getAllWindows().at(0);
        if (window === undefined) {
          throw new Error("Missing application window");
        }
        const loaded = Promise.withResolvers<boolean>();
        window.webContents.once("did-finish-load", () => {
          loaded.resolve(true);
        });
        window.webContents.forcefullyCrashRenderer();
        await loaded.promise;
      });
    };
    await crash();
    // Playwright keeps the initial Page marked as crashed. Check the visible
    // text of the replacement document through the surviving BrowserWindow.
    const connected = async () => {
      await expect
        .poll(
          async () =>
            await app.evaluate(async ({ BrowserWindow }) => {
              const window = BrowserWindow.getAllWindows().at(0);
              const text: unknown = await window?.webContents.executeJavaScript(
                "document.body.innerText"
              );
              return text;
            })
        )
        .toContain("Writable");
    };
    await connected();
    await crash();
    await connected();
    await crash();
    await connected();
    const { messages } = await session.dialogLog();
    expect(messages).toEqual([
      "GameArtCraft reloaded the workspace after a problem.",
      "GameArtCraft stopped responding again.",
      "Quit GameArtCraft?",
      "GameArtCraft stopped responding again.",
    ]);
    expect(readFileSync(manifest)).toEqual(saved);
    const screenshot = await app.evaluate(async ({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows().at(0);
      if (window === undefined) {
        throw new Error("Missing recovered window");
      }
      const image = await window.webContents.capturePage(undefined, {
        stayHidden: true,
      });
      return image.toPNG().toString("base64");
    });
    writeFileSync(
      test.info().outputPath("02-reconnected-project.png"),
      Buffer.from(screenshot, "base64")
    );
    session.note(
      "The renderer reconnected after the first notice, after Quit and Keep working, and after Reload workspace. Manifest bytes stayed unchanged."
    );
  } finally {
    await session.close();
  }
});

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
