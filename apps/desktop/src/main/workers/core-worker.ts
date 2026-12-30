import { createRequire } from "node:module";
import path from "node:path";

import {
  quitImpactSchema,
  workerShutdownResultSchema,
  exportReceiptDestinationSchema,
  exportRetryDestinationSchema,
  exportSaveFolderResultSchema,
  exportDestinationCheckSchema,
  projectChangeSchema,
} from "@gameartcraft/contracts";
import type {
  ExportReceiptInput,
  GodotDeliveryInput,
  GodotUiKitFileInput,
  OpenedProject,
  WorkerShutdownResult,
  WritePngInput,
  WritePngRequest,
} from "@gameartcraft/contracts";
import type { UtilityProcess } from "electron";
import { app, MessageChannelMain, utilityProcess } from "electron";

const restartDelays = [250, 500, 1000, 2000];

export const createCoreWorker = () => {
  let phase: "running" | "waiting" | "failed" | "stopping" = "running";
  let failures = 0;
  let restart: (() => void) | undefined;
  let disconnect: (() => void) | undefined;
  let notifyUnavailable: (() => void) | undefined;
  let notifyProject: ((project: OpenedProject | null) => void) | undefined;
  let restartTimer: ReturnType<typeof setTimeout> | undefined;
  let worker: UtilityProcess;
  let selectedExecutable: string | undefined;
  let pendingPort: Electron.MessagePortMain | undefined;
  const start = () => {
    phase = "running";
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
    child.on("message", (message: unknown) => {
      const change = projectChangeSchema.safeParse(message);
      if (change.success) {
        notifyProject?.(change.data.project);
      }
    });
    child.once("exit", (code) => {
      notifyProject?.(null);
      if (phase === "stopping") {
        return;
      }
      const delay = restartDelays[failures];
      failures += 1;
      const gaveUp = delay === undefined;
      console.warn("Core worker exited", { code, attempt: failures, gaveUp });
      if (gaveUp) {
        phase = "failed";
        pendingPort?.close();
        pendingPort = undefined;
        notifyUnavailable?.();
        return;
      }
      phase = "waiting";
      disconnect?.();
      restartTimer = setTimeout(() => {
        restartTimer = undefined;
        start();
        restart?.();
      }, delay);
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
      | {
          type: "import:select" | "export:select" | "godot:select";
          file: string;
        }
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
    onProjectChange(listener: (project: OpenedProject | null) => void) {
      notifyProject = listener;
    },
    onUnavailable(listener: () => void) {
      notifyUnavailable = listener;
    },
    connected() {
      if (phase === "running") {
        failures = 0;
      }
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
    async selectGodotRoot(folder: string): Promise<boolean> {
      return await select({ type: "godot:select", file: folder });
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
    async getGodotDeliveryPath(
      input: GodotDeliveryInput
    ): Promise<string | null> {
      const file = await ask({ type: "godot:delivery-path", input });
      return typeof file === "string" ? file : null;
    },
    async getUiKitPicturePath(
      input: GodotUiKitFileInput
    ): Promise<string | null> {
      const file = await ask({ type: "godot:ui-kit-picture", input });
      return typeof file === "string" ? file : null;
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
      if (phase === "stopping") {
        port.close();
        return;
      }
      if (phase === "waiting" || phase === "failed") {
        clearTimeout(restartTimer);
        restartTimer = undefined;
        start();
      }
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
      phase = "stopping";
      clearTimeout(restartTimer);
      pendingPort?.close();
      pendingPort = undefined;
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
