import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, _electron as electron } from "@playwright/test";
import type { BrowserWindow, OpenDialogOptions } from "electron";

import { closeApp, test } from "./close-app";
import { unixProviderPath } from "./offline-codex-environment";

const fixture = (account: string) => `#!/bin/sh
if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
read -r line
echo '{"id":1,"result":{"codexHome":"/fixture","platformFamily":"unix","platformOs":"macos","userAgent":"codex-cli/0.174.0"}}'
read -r line
read -r line
echo '{"id":2,"result":{"requiresOpenaiAuth":true,"account":${account}}}'
read -r line
echo '{"id":3,"result":{"imageGeneration":true,"webSearch":true}}'
read -r line
`;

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
  // Packaged smoke must never use a real account or CLIs installed on CI.
  const fixtures = test.info().outputPath("codex-bin");
  mkdirSync(fixtures, { recursive: true });
  const installed = resolve(fixtures, "codex");
  const selected = resolve(fixtures, "selected-codex");
  writeFileSync(installed, fixture("null"), { mode: 0o755 });
  writeFileSync(selected, fixture('{"type":"apiKey"}'), { mode: 0o755 });
  env.PATH = unixProviderPath(fixtures, env.PATH);
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const desktopApp = await electron.launch(
    packaged
      ? {
          env,
          args: [userDataArg],
          executablePath: resolve(appDirectory, "Contents/MacOS/GameArtCraft"),
        }
      : {
          env,
          executablePath: electronPath,
          args: [desktop, userDataArg],
        }
  );
  try {
    const page = await desktopApp.firstWindow();
    if (process.env.GAC_BACKGROUND_TEST === "1") {
      const nativeWindow = await desktopApp.browserWindow(page);
      expect(
        await nativeWindow.evaluate((window: BrowserWindow) =>
          window.isVisible()
        )
      ).toBe(false);
      expect(
        await nativeWindow.evaluate((window: BrowserWindow) =>
          window.isFocused()
        )
      ).toBe(false);
      if (process.platform === "darwin") {
        expect(
          await nativeWindow.evaluate((window: BrowserWindow) =>
            window.getWindowButtonPosition()
          )
        ).toEqual({ x: 16, y: 20 });
      }
    }
    await expect(
      page.getByTitle("Application: 0.1.0 · Core: 0.1.0")
    ).toBeVisible();
    await expect(
      page.locator('meta[http-equiv="Content-Security-Policy"]')
    ).toHaveAttribute("content", /(?:^|; )connect-src 'self';/u);
    if (packaged) {
      const menu = await desktopApp.evaluate(({ Menu }) =>
        Menu.getApplicationMenu()?.items.map((item) => ({
          role: item.role?.toLowerCase(),
          commands: item.submenu?.items.map((command) => command.role) ?? [],
        }))
      );
      // File and View are our own menus, so they have no role.
      expect(menu?.map((item) => item.role)).toEqual([
        "appmenu",
        undefined,
        "editmenu",
        undefined,
        "windowmenu",
        "help",
      ]);
      expect(menu?.flatMap((item) => item.commands)).toEqual(
        expect.arrayContaining(["quit", "copy", "paste"])
      );
    }
    const firstLayer = await page.evaluate(() => {
      const rule = [...document.styleSheets]
        .flatMap((sheet) => [...sheet.cssRules])
        .find(
          (entry) =>
            entry instanceof CSSLayerStatementRule ||
            entry instanceof CSSLayerBlockRule
        );
      if (rule instanceof CSSLayerStatementRule) {
        return rule.nameList[0];
      }
      return rule instanceof CSSLayerBlockRule ? rule.name : null;
    });
    expect(firstLayer).toBe("ui-sdk");
    const art = test.info().outputPath("art");
    mkdirSync(art, { recursive: true });
    writeFileSync(resolve(art, "existing.png"), "preserve me");
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    const name = page.getByRole("textbox", { name: "Project name" });
    await name.fill("Ormancı Platformer");
    const chooseFolder = page.getByRole("button", { name: "Choose folder" });
    await desktopApp.evaluate(({ dialog }) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({
          canceled: true,
          filePaths: [],
        });
    });
    await chooseFolder.focus();
    await chooseFolder.press("Enter");
    await expect(page.getByText("No folder selected")).toBeVisible();
    await expect(chooseFolder).toBeEnabled();
    await page.getByRole("button", { name: "Create Project" }).click();
    await expect(page.getByText("Choose a project folder.")).toBeVisible();
    await expect(chooseFolder).toBeFocused();
    await expect(chooseFolder).toHaveAttribute("aria-invalid", "true");
    await desktopApp.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async (
        _window: BrowserWindow | OpenDialogOptions,
        options?: OpenDialogOptions
      ) => {
        if (
          options?.properties?.includes("openDirectory") !== true ||
          !options.properties.includes("createDirectory")
        ) {
          throw new Error("Expected native folder picker");
        }
        return await Promise.resolve({ canceled: false, filePaths: [folder] });
      };
    }, art);
    await chooseFolder.focus();
    await chooseFolder.press("Enter");
    await expect(page.getByTitle(art, { exact: true }).first()).toBeVisible();
    const formAccessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(formAccessibility.violations).toEqual([]);
    const create = page.getByRole("button", { name: "Create Project" });
    await create.focus();
    await create.press("Enter");
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Ormancı Platformer", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByTitle(realpathSync(art), { exact: true }).first()
    ).toBeVisible();
    expect(
      JSON.parse(readFileSync(resolve(art, "gameartcraft.json"), "utf-8"))
    ).toMatchObject({
      schemaVersion: 1,
      name: "Ormancı Platformer",
    });
    expect(readFileSync(resolve(art, "existing.png"), "utf-8")).toBe(
      "preserve me"
    );

    const libraryPanel = page.getByRole("region", { name: "Library" });
    await expect(libraryPanel).toBeVisible();
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByRole("region", { name: "AI Connection" })
    ).toBeVisible();
    await expect(
      page.getByText("No ChatGPT session.", { exact: false })
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Connection details" })
        .getByTitle(installed)
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Connection details" })
        .getByText("0.174.0", { exact: true })
    ).toBeVisible();
    // The OS file dialog is the system boundary. The renderer sends no path.
    await desktopApp.evaluate(({ dialog }, executable) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({
          canceled: false,
          filePaths: [executable],
        });
    }, selected);
    const choose = page.getByRole("button", {
      name: "Choose Codex executable",
    });
    await choose.focus();
    await choose.press("Enter");
    await expect(
      page.getByText("Codex is signed in with an API key.", { exact: false })
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Connection details" })
        .getByTitle(selected)
    ).toBeVisible();
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(accessibility.violations).toEqual([]);
    if (process.env.GAC_BACKGROUND_TEST === "1") {
      const nativeWindow = await desktopApp.browserWindow(page);
      expect(
        await nativeWindow.evaluate((window: BrowserWindow) =>
          window.isVisible()
        )
      ).toBe(false);
      expect(
        await nativeWindow.evaluate((window: BrowserWindow) =>
          window.isFocused()
        )
      ).toBe(false);
    }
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
    expect(
      await page.evaluate(() => {
        const bridge: unknown = Reflect.get(window, "gameArtCraftDesktop");
        if (typeof bridge !== "object" || bridge === null) {
          throw new Error("Preload API is unavailable");
        }
        return Object.getOwnPropertyNames(bridge)
          .toSorted()
          .map((key) => [key, typeof Reflect.get(bridge, key)]);
      })
    ).toEqual([
      ["chooseCodexExecutable", "function"],
      ["chooseExportDestination", "function"],
      ["chooseExportPng", "function"],
      ["chooseGodotRoot", "function"],
      ["chooseImportPng", "function"],
      ["chooseProjectFolder", "function"],
      ["dropImportPng", "function"],
      ["forgetRecentProject", "function"],
      ["notifyJobFinished", "function"],
      ["openGodotUiKitPicture", "function"],
      ["recentProjects", "function"],
      ["selectProjectFolder", "function"],
      ["showExportInFolder", "function"],
      ["showGodotDelivery", "function"],
      ["showProjectFolder", "function"],
    ]);
    expect(
      await page.evaluate(() =>
        Object.entries(Object.getOwnPropertyDescriptors(window))
          .filter(
            ([, descriptor]) =>
              Object.hasOwn(descriptor, "value") &&
              descriptor.writable === false &&
              descriptor.configurable === false
          )
          .map(([key]) => key)
          .toSorted()
      )
    ).toEqual(["Infinity", "NaN", "gameArtCraftDesktop", "undefined"]);
    if (packaged) {
      expect(page.url()).toBe("gac://desktop/index.html");
      expect(
        await page.evaluate(`Promise.all(["clipboard-write", "clipboard-read"].map(async name =>
        (await navigator.permissions.query({name})).state))`)
      ).toEqual(["granted", "denied"]);
      expect(
        await page.evaluate(async () => {
          const response = await fetch("/package.json");
          return response.status;
        })
      ).toBe(404);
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
    await expect(
      page.getByTitle("Application: 0.1.0 · Core: 0.1.0")
    ).toBeVisible();
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByText("Codex is signed in with an API key.", { exact: false })
    ).toBeVisible();
    if (packaged) {
      await page.screenshot({
        path: test.info().outputPath("walking-skeleton.png"),
      });
    }
  } finally {
    await closeApp(desktopApp);
  }
});

// electron-vite supplies an origin without a trailing slash. Chromium reports
// the canonical URL with a slash for the main frame.
test("development renderer origin connects automatically", async () => {
  test.skip(process.env.PACKAGED_SMOKE === "1", "Development URL only");

  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const fixtures = test.info().outputPath("codex-bin");
  mkdirSync(fixtures, { recursive: true });
  const installed = resolve(fixtures, "codex");
  writeFileSync(installed, fixture("null"), { mode: 0o755 });
  const { preview } = await import("vite");
  const server = await preview({
    configFile: false,
    root: desktop,
    build: { outDir: "out/renderer" },
    preview: { host: "127.0.0.1", port: 0 },
  });
  try {
    const address = server.httpServer.address();
    if (address === null || typeof address === "string") {
      throw new Error("Renderer server address unavailable");
    }
    const env = Object.fromEntries(
      Object.entries(process.env).flatMap(([key, value]) =>
        key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
          ? [[key, value]]
          : []
      )
    );
    env.PATH = unixProviderPath(fixtures, env.PATH);
    env.ELECTRON_RENDERER_URL = `http://127.0.0.1:${address.port}`;
    const desktopApp = await electron.launch({
      env,
      executablePath: electronPath,
      args: [desktop, `--user-data-dir=${test.info().outputPath("user-data")}`],
    });
    try {
      const page = await desktopApp.firstWindow();
      await expect(
        page.getByTitle("Application: 0.1.0 · Core: 0.1.0")
      ).toBeVisible();
      await page
        .getByRole("button", { name: "AI Connection", exact: true })
        .click();
      await expect(
        page.getByText("No ChatGPT session.", { exact: false })
      ).toBeVisible();
      const selected = resolve(fixtures, "selected-codex");
      writeFileSync(selected, fixture('{"type":"apiKey"}'), { mode: 0o755 });
      await desktopApp.evaluate(({ dialog }, executable) => {
        dialog.showOpenDialog = async () =>
          await Promise.resolve({
            canceled: false,
            filePaths: [executable],
          });
      }, selected);
      await page
        .getByRole("button", { name: "Choose Codex executable" })
        .click();
      await expect(
        page
          .getByRole("region", { name: "Connection details" })
          .getByTitle(selected)
      ).toBeVisible();
    } finally {
      await closeApp(desktopApp);
    }
  } finally {
    await server.close();
  }
});
