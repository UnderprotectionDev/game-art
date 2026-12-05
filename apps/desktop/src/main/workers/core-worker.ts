import { createRequire } from "node:module";
import path from "node:path";

import type { UtilityProcess } from "electron";
import { app, MessageChannelMain, utilityProcess } from "electron";

import { installCodexLoginBrowser } from "../ipc/codex-login";

export const createCoreWorker = () => {
  let stopping = false;
  let restart: (() => void) | undefined;
  let restartTimer: ReturnType<typeof setTimeout> | undefined;
  let worker: UtilityProcess;
  let selectedExecutable: string | undefined;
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
      [app.getVersion(), binary, path.join(app.getPath("userData"), "logs")],
      { serviceName: "GameArtCraft Core" }
    );
    installCodexLoginBrowser(child);
    child.once("spawn", () => {
      if (selectedExecutable !== undefined) {
        child.postMessage(
          {
            type: "codex:select",
            executable: selectedExecutable,
          },
          []
        );
      }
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
  const select = async (
    selection:
      | { type: "codex:select"; executable: string }
      | { type: "project:select"; folder: string }
  ): Promise<boolean> => {
    if (worker.pid === undefined) {
      return false;
    }
    const { port1, port2 } = new MessageChannelMain();
    const { promise, resolve } = Promise.withResolvers<boolean>();
    const timer = setTimeout(() => {
      port1.close();
      resolve(false);
    }, 5000);
    port1.once("message", () => {
      clearTimeout(timer);
      port1.close();
      resolve(true);
    });
    port1.start();
    worker.postMessage(selection, [port2]);
    return await promise;
  };
  return {
    async selectCodexExecutable(executable: string): Promise<boolean> {
      selectedExecutable = executable;
      return await select({ type: "codex:select", executable });
    },
    async selectProjectFolder(folder: string): Promise<boolean> {
      return await select({ type: "project:select", folder });
    },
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
    async stop() {
      stopping = true;
      clearTimeout(restartTimer);
      pendingPort?.close();
      if (worker.pid === undefined) {
        return;
      }
      const { port1, port2 } = new MessageChannelMain();
      const { promise, resolve } = Promise.withResolvers<boolean>();
      const timer = setTimeout(() => {
        resolve(false);
      }, 20_000);
      const exited = () => {
        resolve(true);
      };
      worker.once("exit", exited);
      port1.once("message", () => {
        resolve(true);
      });
      port1.start();
      worker.postMessage("shutdown", [port2]);
      await promise;
      clearTimeout(timer);
      port1.close();
      worker.removeListener("exit", exited);
      if (worker.pid !== undefined) {
        worker.kill();
      }
    },
  };
};
