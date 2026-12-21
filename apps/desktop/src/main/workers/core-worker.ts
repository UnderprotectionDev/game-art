import { createRequire } from "node:module";
import path from "node:path";

import {
  quitImpactSchema,
  workerShutdownResultSchema,
  exportReceiptDestinationSchema,
  exportRetryDestinationSchema,
  exportSaveFolderResultSchema,
  exportDestinationCheckSchema,
} from "@gameartcraft/contracts";
import type {
  ExportReceiptInput,
  WorkerShutdownResult,
  WritePngInput,
  WritePngRequest,
} from "@gameartcraft/contracts";
import type { UtilityProcess } from "electron";
import { app, MessageChannelMain, utilityProcess } from "electron";

import { installCodexLoginBrowser } from "../ipc/codex-login";

export const createCoreWorker = () => {
  let stopping = false;
  let restart: (() => void) | undefined;
  let disconnect: (() => void) | undefined;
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
      [app.getVersion(), binary, app.getPath("userData")],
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
        disconnect?.();
        restartTimer = setTimeout(() => {
          start();
          restart?.();
        }, 250);
      }
    });
    worker = child;
  };
  start();
  /** One request over a private port; null when the worker cannot answer. */
  const ask = async (message: unknown): Promise<unknown> => {
    if (worker.pid === undefined) {
      return null;
    }
    const { port1, port2 } = new MessageChannelMain();
    const { promise, resolve } = Promise.withResolvers<unknown>();
    const unavailable = () => {
      resolve(null);
    };
    const timer = setTimeout(unavailable, 5000);
    port1.once("close", unavailable);
    port1.once("message", (event) => {
      resolve(event.data);
    });
    port1.start();
    try {
      worker.postMessage(message, [port2]);
      return await promise;
    } catch {
      port2.close();
      return null;
    } finally {
      clearTimeout(timer);
      port1.close();
    }
  };
  const select = async (
    selection:
      | { type: "codex:select"; executable: string }
      | { type: "project:select"; folder: string }
      | { type: "import:select" | "export:select"; file: string }
  ): Promise<boolean> => (await ask(selection)) === true;
  const currentFolder = async (): Promise<string | null> => {
    const folder = await ask("project:current-folder");
    return typeof folder === "string" ? folder : null;
  };
  return {
    currentFolder,
    async quitImpact() {
      const result = quitImpactSchema.safeParse(await ask("shutdown:impact"));
      return result.success
        ? result.data
        : { projectName: null, activeJobIds: null };
    },
    onDisconnect(listener: () => void) {
      disconnect = listener;
    },
    async selectCodexExecutable(executable: string): Promise<boolean> {
      selectedExecutable = executable;
      return await select({ type: "codex:select", executable });
    },
    async selectProjectFolder(folder: string): Promise<boolean> {
      return await select({ type: "project:select", folder });
    },
    async selectImportPng(file: string): Promise<boolean> {
      return await select({ type: "import:select", file });
    },
    async reserveExport(
      input: WritePngInput,
      retrySelectionId?: string
    ): Promise<string | null> {
      const result = await ask(
        retrySelectionId === undefined
          ? { type: "export:reserve", input }
          : {
              type: "export:reserve",
              input: { ...input, selectionId: retrySelectionId },
              retry: true,
            }
      );
      return typeof result === "string" ? result : null;
    },
    async getExportRetryDestination(input: WritePngRequest) {
      const result = exportRetryDestinationSchema.safeParse(
        await ask({ type: "export:retry-destination", input })
      );
      return result.success ? result.data : null;
    },
    async getExportSaveFolder(projectId: string, fallbackFolders: string[]) {
      const result = exportSaveFolderResultSchema.safeParse(
        await ask({ type: "export:save-folder", projectId, fallbackFolders })
      );
      return result.success && "Ok" in result.data ? result.data.Ok : null;
    },
    async checkExportDestination(projectId: string, file: string) {
      const result = exportDestinationCheckSchema.safeParse(
        await ask({ type: "export:check-destination", projectId, file })
      );
      return result.success ? result.data : null;
    },
    async getExportReceipt(
      input: ExportReceiptInput,
      verifyReplacement = false
    ) {
      const result = exportReceiptDestinationSchema.safeParse(
        await ask({ type: "export:receipt", input, verifyReplacement })
      );
      return result.success ? result.data : null;
    },
    async selectExportDestination(
      id: string,
      file: string,
      confirmedVersion: string | null
    ): Promise<boolean> {
      return (
        (await ask({
          type: "export:destination",
          id,
          file,
          confirmedVersion,
        })) === true
      );
    },
    async selectExportPng(file: string): Promise<boolean> {
      return await select({ type: "export:select", file });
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
    async stop(): Promise<WorkerShutdownResult> {
      stopping = true;
      clearTimeout(restartTimer);
      pendingPort?.close();
      const unconfirmed = { Err: "WORKER_SHUTDOWN_UNCONFIRMED" } as const;
      if (worker.pid === undefined) {
        return unconfirmed;
      }
      const { port1, port2 } = new MessageChannelMain();
      const { promise, resolve } =
        Promise.withResolvers<WorkerShutdownResult>();
      const timer = setTimeout(() => {
        resolve(unconfirmed);
      }, 20_000);
      const exited = () => {
        resolve(unconfirmed);
      };
      worker.once("exit", exited);
      port1.once("message", (event) => {
        const result = workerShutdownResultSchema.safeParse(event.data);
        resolve(result.success ? result.data : unconfirmed);
      });
      port1.start();
      try {
        worker.postMessage("shutdown", [port2]);
        return await promise;
      } catch {
        return unconfirmed;
      } finally {
        clearTimeout(timer);
        port1.close();
        worker.removeListener("exit", exited);
        if (worker.pid !== undefined) {
          worker.kill();
        }
      }
    },
  };
};
