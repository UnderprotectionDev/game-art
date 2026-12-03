import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { test, expect, _electron as electron } from "@playwright/test";

test("compiled Electron round trip and worker recovery", async () => {
  const packaged = process.env.PACKAGED_SMOKE === "1";
  const desktop = resolve(import.meta.dirname, "..");
  const appDirectory = resolve(desktop, "dist/mac-arm64/GameArtCraft.app");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  // T3 and other Electron-hosted shells may export ELECTRON_RUN_AS_NODE.
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  const desktopApp = await electron.launch(
    packaged
      ? {
          env,
          executablePath: resolve(appDirectory, "Contents/MacOS/GameArtCraft"),
        }
      : {
          env,
          executablePath: electronPath,
          args: [desktop],
        }
  );
  try {
    const page = await desktopApp.firstWindow();
    await expect(page.getByText("Application: 0.1.0")).toBeVisible();
    await expect(page.getByText("Core: 0.1.0")).toBeVisible();
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(accessibility.violations).toEqual([]);
    expect(
      await page.evaluate(() => ({
        require: typeof globalThis.require,
        process: typeof globalThis.process,
        buffer: typeof globalThis.Buffer,
      }))
    ).toEqual({
      require: "undefined",
      process: "undefined",
      buffer: "undefined",
    });
    if (packaged) {
      const entries = await desktopApp.evaluate(({ app }) => {
        const fs = process.getBuiltinModule("node:fs");
        if (fs === undefined) {
          throw new Error("Missing filesystem module");
        }
        return fs.readdirSync(app.getAppPath()).toSorted();
      });
      expect(entries).toEqual(["out", "package.json"]);
      const resources = resolve(appDirectory, "Contents/Resources");
      expect(existsSync(resolve(resources, "app.asar"))).toBe(true);
      expect(readdirSync(resolve(resources, "native"))).toContain(
        "gameartcraft-native.darwin-arm64.node"
      );
    }
    const oldPid = await desktopApp.evaluate(({ app }) => {
      const worker = app
        .getAppMetrics()
        .find((metric) => metric.name === "GameArtCraft Core");
      if (!worker) {
        throw new Error("Core utility process not found");
      }
      process.kill(worker.pid, "SIGKILL");
      return worker.pid;
    });
    await expect
      .poll(
        async () =>
          await desktopApp.evaluate(
            ({ app }) =>
              app
                .getAppMetrics()
                .find((metric) => metric.name === "GameArtCraft Core")?.pid
          )
      )
      .not.toBe(oldPid);
    await expect
      .poll(
        async () =>
          await desktopApp.evaluate(({ app }) =>
            Boolean(
              app
                .getAppMetrics()
                .find((metric) => metric.name === "GameArtCraft Core")
            )
          )
      )
      .toBe(true);
    await page.reload();
    await expect(page.getByText("Core: 0.1.0")).toBeVisible();
    if (packaged) {
      await page.screenshot({
        path: test.info().outputPath("walking-skeleton.png"),
      });
    }
  } finally {
    await desktopApp.close();
  }
});
