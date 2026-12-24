import path from "node:path";
import { pathToFileURL } from "node:url";

import { app, BrowserWindow, Menu, net, protocol } from "electron";
import type { WebContents } from "electron";

import { installConnection } from "./ipc/connection";
import { createExportDestinationChooser } from "./ipc/export-destination";
import { installQuitConfirmation } from "./ipc/quit";
import { createCoreWorker } from "./workers/core-worker";

// The Playwright runner opts into a hidden, non-activating instance. Normal
// launches retain the operating system's ordinary window and timer behavior.
const backgroundTest = process.env.GAC_BACKGROUND_TEST === "1";

if (app.isPackaged) {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: "gac",
      privileges: { standard: true, secure: true, supportFetchAPI: true },
    },
  ]);
}

function packagedRenderer() {
  protocol.handle("gac", async (request) => {
    const url = new URL(request.url);
    if (
      request.method !== "GET" ||
      url.host !== "desktop" ||
      (url.pathname !== "/index.html" &&
        !/^\/assets\/[a-zA-Z0-9_-]+\.(?:js|css|png|ttf)$/u.test(url.pathname))
    ) {
      return new Response(null, { status: 404 });
    }
    const file = path.join(app.getAppPath(), "out", "renderer", url.pathname);
    return await net.fetch(pathToFileURL(file).href);
  });
  return "gac://desktop/index.html";
}

function developmentRenderer() {
  if (process.env.ELECTRON_RENDERER_URL !== undefined) {
    return new URL(process.env.ELECTRON_RENDERER_URL).href;
  }
  const renderer =
    backgroundTest && process.env.GAC_UX_AUDIT === "1"
      ? "renderer-audit"
      : "renderer";
  return pathToFileURL(
    path.join(app.getAppPath(), "out", renderer, "index.html")
  ).href;
}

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
  const url = app.isPackaged ? packagedRenderer() : developmentRenderer();
  const canWriteClipboard = (
    contents: WebContents | null,
    permission: string,
    details: { isMainFrame: boolean; requestingUrl?: string }
  ) =>
    permission === "clipboard-sanitized-write" &&
    contents === window.webContents &&
    details.isMainFrame &&
    details.requestingUrl === url &&
    contents.getURL() === url;
  window.webContents.session.setPermissionRequestHandler(
    (contents, permission, respond, details) => {
      respond(canWriteClipboard(contents, permission, details));
    }
  );
  window.webContents.session.setPermissionCheckHandler(
    (contents, permission, _origin, details) =>
      canWriteClipboard(contents, permission, details)
  );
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
    () => {
      worker.connected();
    },
    async (executable) => await worker.selectCodexExecutable(executable),
    async (folder) => await worker.selectProjectFolder(folder),
    async (file) => await worker.selectImportPng(file),
    async (file) => await worker.selectExportPng(file),
    worker.currentFolder,
    createExportDestinationChooser(window, worker),
    async (input) => await worker.getExportReceipt(input)
  );
  const sendCoreStatus = (status: "core:disconnected" | "core:failed") => {
    if (!window.isDestroyed() && window.webContents.getURL() === url) {
      window.webContents.send(status);
    }
  };
  worker.onDisconnect(() => {
    sendCoreStatus("core:disconnected");
  });
  worker.onUnavailable(() => {
    sendCoreStatus("core:failed");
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
