import { createRequire } from "node:module";
import path from "node:path";

import type { UtilityProcess } from "electron";
import { app, utilityProcess } from "electron";

export const createCoreWorker = () => {
  let stopping = false;
  let restart: (() => void) | undefined;
  let restartTimer: ReturnType<typeof setTimeout> | undefined;
  let worker: UtilityProcess;
  let pendingPort: Electron.MessagePortMain | undefined;
  const start = () => {
    const binary = app.isPackaged
      ? path.join(process.resourcesPath, "native")
      : path.dirname(
          createRequire(import.meta.url).resolve(
            "@gameartcraft/native/package.json"
          )
        );
    const child = utilityProcess.fork(
      path.join(app.getAppPath(), "out/main/worker.mjs"),
      [app.getVersion(), binary],
      { serviceName: "GameArtCraft Core" }
    );
    child.once("spawn", () => {
      if (pendingPort !== undefined) {
        child.postMessage("connect", [pendingPort]);
        pendingPort = undefined;
      }
    });
    child.once("exit", (code) => {
      if (!stopping) {
        console.warn("Core worker exited", { code });
        restartTimer = setTimeout(() => {
          start();
          restart?.();
        }, 250);
      }
    });
    worker = child;
  };
  start();
  return {
    connect(port: Electron.MessagePortMain) {
      if (worker.pid === undefined) {
        pendingPort?.close();
        pendingPort = port;
        return;
      }
      worker.postMessage("connect", [port]);
    },
    onRestart(listener: () => void) {
      restart = listener;
    },
    stop() {
      stopping = true;
      clearTimeout(restartTimer);
      pendingPort?.close();
      worker.kill();
    },
  };
};
