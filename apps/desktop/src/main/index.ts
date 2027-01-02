import path from "node:path";
import { pathToFileURL } from "node:url";

import type { AppCommand, OpenedProject } from "@gameartcraft/contracts";
import {
  app,
  BrowserWindow,
  dialog,
  net,
  Notification,
  protocol,
} from "electron";
import type { WebContents } from "electron";

import { installConnection } from "./ipc/connection";
import { createExportDestinationChooser } from "./ipc/export-destination";
import { createJobNotifier } from "./ipc/job-notice";
import { installQuitConfirmation } from "./ipc/quit";
import { installApplicationMenu } from "./menu";
import { createDesktopState } from "./state/desktop-state";
import { keepWindowBounds, restoredBounds } from "./state/window-bounds";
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
        !/^\/assets\/[a-zA-Z0-9_-]+\.(?:js|css|png|ttf|webp)$/u.test(
          url.pathname
        ))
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
  const desktopState = createDesktopState(app.getPath("userData"));
  const savedBounds = desktopState.windowBounds();
  const forcedScale = app.commandLine.getSwitchValue(
    "force-device-scale-factor"
  );
  const window = new BrowserWindow({
    show: !backgroundTest,
    ...restoredBounds(savedBounds),
    minWidth: 760,
    minHeight: 550,
    ...(process.platform === "darwin"
      ? {
          titleBarStyle: "hiddenInset" as const,
          trafficLightPosition: { x: 16, y: 20 },
        }
      : {}),
    webPreferences: {
      // On Windows a hidden renderer can stop producing frames for capture.
      // Offscreen rendering fixes the device scale at 1, so leave other
      // requested scales on the native (still hidden) rendering path.
      offscreen:
        backgroundTest &&
        process.platform === "win32" &&
        (!forcedScale || Number(forcedScale) === 1),
      backgroundThrottling: !backgroundTest,
      devTools: !app.isPackaged,
      preload: path.join(app.getAppPath(), "out/preload/index.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  if (savedBounds?.maximized === true && !backgroundTest) {
    window.maximize();
  }
  keepWindowBounds(window, desktopState);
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
  const sendCommand = (command: AppCommand) => {
    if (!window.isDestroyed() && window.webContents.getURL() === url) {
      window.webContents.send("app:command", command);
    }
  };
  const worker = createCoreWorker();
  // Kept by the worker facade and sent as soon as the process is up.
  const codexExecutable = desktopState.codexExecutable();
  if (codexExecutable !== undefined) {
    void worker.selectCodexExecutable(codexExecutable);
  }
  const reconnect = installConnection(
    window,
    url,
    (port) => {
      worker.connect(port);
    },
    () => {
      worker.connected();
    },
    async (executable) => {
      const accepted = await worker.selectCodexExecutable(executable);
      if (accepted) {
        desktopState.rememberCodexExecutable(executable);
      }
      return accepted;
    },
    async (folder) => await worker.selectProjectFolder(folder),
    async (file) => await worker.selectImportPng(file),
    async (file) => await worker.selectExportPng(file),
    async (folder) => await worker.selectGodotRoot(folder),
    worker.currentFolder,
    createExportDestinationChooser(window, worker),
    async (input) => await worker.getExportReceipt(input),
    async (input) => await worker.getGodotDeliveryPath(input),
    async (input) => await worker.getUiKitPicturePath(input),
    desktopState,
    createJobNotifier({
      focused: () => window.isDestroyed() || window.isFocused(),
      // Hidden test runs never put a banner on the user's screen.
      create: ({ title, body }) =>
        !backgroundTest && Notification.isSupported()
          ? new Notification({ title, body })
          : null,
      open: (job) => {
        if (window.isDestroyed()) {
          return;
        }
        if (window.isMinimized()) {
          window.restore();
        }
        window.show();
        window.focus();
        sendCommand({ type: "job:review", ...job });
      },
    })
  );
  let openProject: OpenedProject | null = null;
  const updateMenu = () => {
    installApplicationMenu({
      project: openProject,
      recent: desktopState.recentProjects(),
      send: sendCommand,
    });
  };
  updateMenu();
  desktopState.onRecentChange(updateMenu);
  worker.onProjectChange((project) => {
    openProject = project;
    if (project === null) {
      updateMenu();
    } else {
      desktopState.remember(project);
    }
  });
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
  // The worker still owns the Project. Ask before retrying a crash loop.
  let lastRecovery = -Infinity;
  const recoverRenderer = async () => {
    const now = performance.now();
    if (now - lastRecovery < 60_000) {
      const { response } = await dialog.showMessageBox(window, {
        type: "error",
        message: "GameArtCraft stopped responding again.",
        detail:
          "Reload the workspace to reconnect to the project. Unsaved edits may have been lost.",
        buttons: ["Reload workspace", "Quit"],
        cancelId: 0,
      });
      if (response === 1) {
        app.quit();
        return;
      }
      if (!window.isDestroyed()) {
        lastRecovery = performance.now();
        window.webContents.reload();
      }
      return;
    }
    lastRecovery = now;
    window.webContents.reload();
    await dialog.showMessageBox(window, {
      type: "warning",
      message: "GameArtCraft reloaded the workspace after a problem.",
      detail: "Saved work is unchanged. Unsaved edits may have been lost.",
      buttons: ["OK"],
    });
  };
  window.webContents.on("render-process-gone", (_event, details) => {
    if (details.reason === "clean-exit" || window.isDestroyed()) {
      return;
    }
    console.error("Renderer exited", {
      reason: details.reason,
      exitCode: details.exitCode,
    });
    void recoverRenderer();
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
