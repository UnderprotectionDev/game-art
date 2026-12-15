import path from "node:path";
import { pathToFileURL } from "node:url";

import { app, BrowserWindow } from "electron";

import { installConnection } from "./ipc/connection";
import { createExportDestinationChooser } from "./ipc/export-destination";
import { createCoreWorker } from "./workers/core-worker";

// The Playwright runner opts into a hidden, non-activating instance. Normal
// launches retain the operating system's ordinary window and timer behavior.
const backgroundTest = process.env.GAC_BACKGROUND_TEST === "1";

const start = async () => {
  const window = new BrowserWindow({
    show: !backgroundTest,
    width: 1440,
    height: 900,
    minWidth: 760,
    minHeight: 550,
    ...(process.platform === "darwin"
      ? {
          titleBarStyle: "hiddenInset" as const,
          trafficLightPosition: { x: 16, y: 20 },
        }
      : {}),
    webPreferences: {
      backgroundThrottling: !backgroundTest,
      preload: path.join(app.getAppPath(), "out/preload/index.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  const devUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;
  // Chromium canonicalizes an HTTP origin to a URL with a trailing slash.
  // Use the same canonical URL for loading and exact main-frame IPC checks.
  const url =
    devUrl === undefined
      ? pathToFileURL(path.join(app.getAppPath(), "out/renderer/index.html"))
          .href
      : new URL(devUrl).href;
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => {
    event.preventDefault();
  });
  const worker = createCoreWorker();
  const reconnect = installConnection(
    window,
    url,
    (port) => {
      worker.connect(port);
    },
    async (executable) => await worker.selectCodexExecutable(executable),
    async (folder) => await worker.selectProjectFolder(folder),
    async (file) => await worker.selectImportPng(file),
    async (file) => await worker.selectExportPng(file),
    worker.currentFolder,
    createExportDestinationChooser(window, worker),
    async (input) => await worker.getExportReceipt(input)
  );
  worker.onRestart(reconnect);
  let stopped = false;
  let stopping = false;
  app.on("before-quit", (event) => {
    if (stopped) {
      return;
    }
    event.preventDefault();
    if (stopping) {
      return;
    }
    stopping = true;
    void (async () => {
      try {
        const result = await worker.stop();
        if ("Err" in result) {
          console.error(
            "Core worker shutdown not confirmed; generation jobs will require recovery",
            { code: result.Err }
          );
        }
      } finally {
        stopped = true;
        app.quit();
      }
    })();
  });
  app.on("window-all-closed", () => {
    app.quit();
  });
  await window.loadURL(url);
};
// Await readiness inside an asynchronous function, not at module top level.
const run = async () => {
  try {
    if (backgroundTest && process.platform === "darwin") {
      // Accessory policy avoids adding a Dock app or activating a regular
      // desktop window. Unlike prohibited, it still permits a hidden window.
      app.setActivationPolicy("accessory");
    }
    await app.whenReady();
    await start();
  } catch (error) {
    console.error("Desktop startup failed", error);
    app.exit(1);
  }
};
void run();
