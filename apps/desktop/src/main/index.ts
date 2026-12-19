import path from "node:path";
import { pathToFileURL } from "node:url";

import { app, BrowserWindow, Menu } from "electron";

import { installConnection } from "./ipc/connection";
import { createExportDestinationChooser } from "./ipc/export-destination";
import { installQuitConfirmation } from "./ipc/quit";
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
      devTools: !app.isPackaged,
      preload: path.join(app.getAppPath(), "out/preload/index.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  const devUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;
  const renderer =
    !app.isPackaged && backgroundTest && process.env.GAC_UX_AUDIT === "1"
      ? "renderer-audit"
      : "renderer";
  // Chromium canonicalizes an HTTP origin to a URL with a trailing slash.
  // Use the same canonical URL for loading and exact main-frame IPC checks.
  const url =
    devUrl === undefined
      ? pathToFileURL(
          path.join(app.getAppPath(), "out", renderer, "index.html")
        ).href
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
  worker.onDisconnect(() => {
    if (!window.isDestroyed() && window.webContents.getURL() === url) {
      window.webContents.send("core:disconnected");
    }
  });
  worker.onRestart(reconnect);
  installQuitConfirmation(window, url, worker);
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
    if (app.isPackaged) {
      Menu.setApplicationMenu(
        Menu.buildFromTemplate([
          { role: process.platform === "darwin" ? "appMenu" : "fileMenu" },
          { role: "editMenu" },
          { role: "windowMenu" },
        ])
      );
    }
    await start();
  } catch (error) {
    console.error("Desktop startup failed", error);
    app.exit(1);
  }
};
void run();
