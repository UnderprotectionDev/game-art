import { RPCHandler } from "@orpc/server/message-port";

import { openCodexLoginBrowser } from "./ipc/codex-login-browser";
import { createRouter } from "./ipc/router";
import { loadCore } from "./native";

const [appVersion, directory, logs] = process.argv.slice(-3);
if (!appVersion || !directory || !logs) {
  throw new Error("Missing core worker configuration");
}
const core = loadCore(directory, logs);
let selectedExecutable: string | undefined;
let selectedProjectFolder: string | undefined;
let shuttingDown = false;
let selectedImport: { file: string; projectId: string } | undefined;
let importSelectionVersion = 0;
let selectedExport: { file: string; projectId: string } | undefined;
let exportSelectionVersion = 0;
function clearExportSelection() {
  selectedExport = undefined;
  exportSelectionVersion += 1;
}
function clearImportSelection() {
  selectedImport = undefined;
  importSelectionVersion += 1;
}
const handler = new RPCHandler(
  createRouter(
    appVersion,
    core.coreVersion,
    {
      diagnose: async () => await core.diagnoseCodex(selectedExecutable),
      current: () => core.currentDiagnosis(),
    },
    {
      async start() {
        const started = await core.startCodexLogin(selectedExecutable);
        if (
          started.authUrl !== null &&
          !(await openCodexLoginBrowser(started.authUrl))
        ) {
          core.cancelCodexLogin();
          return { browserOpened: false };
        }
        return { browserOpened: true, status: started.status };
      },
      status: () => core.codexLoginStatus(),
      cancel: () => core.cancelCodexLogin(),
    },
    {
      create: async (name) =>
        shuttingDown || selectedProjectFolder === undefined
          ? { Err: "FOLDER_REQUIRED" }
          : await core.createProject(selectedProjectFolder, name),
      current: async () => await core.currentProject(),
      open: async () =>
        shuttingDown || selectedProjectFolder === undefined
          ? { Err: "FOLDER_REQUIRED" }
          : await core.openProject(selectedProjectFolder),
      close: async () => {
        clearImportSelection();
        clearExportSelection();
        selectedProjectFolder = undefined;
        return await core.closeProject();
      },
    },
    {
      start: async (input) =>
        shuttingDown ? { Err: "PROJECT_REQUIRED" } : await core.startJob(input),
      cancel: async (input) => await core.cancelJob(input),
      retry: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.retrySlot(input),
      usageLimit: async () => await core.usageLimit(),
      recheckUsageLimit: async () =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.recheckUsageLimit(),
      continueAfterLimit: async (projectId) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.continueAfterLimit(projectId),
      preview: async (input) => await core.previewCandidate(input),
      referencePreview: async (input) => await core.previewReference(input),
      list: async (projectId) => await core.listJobs(projectId),
    },
    {
      async importPng(input) {
        const selected = selectedImport;
        clearImportSelection();
        if (shuttingDown) {
          return { Err: "PROJECT_REQUIRED" };
        }
        if (selected === undefined || selected.projectId !== input.projectId) {
          return { Err: "FILE_REQUIRED" };
        }
        return await core.importPng(input, selected.file);
      },
      listImports: async (input) => await core.listImports(input),
      importedSourcePreview: async (input) =>
        await core.importedSourcePreview(input),
    },
    {
      saveStyleProfile: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.saveStyleProfile(input),
      getStyleProfile: async (input) => await core.getStyleProfile(input),
      savePalette: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.savePalette(input),
      listPalettes: async (input) => await core.listPalettes(input),
    },
    {
      inspectPixelGrid: async (input) => await core.inspectPixelGrid(input),
      gridSourcePreview: async (input) => await core.gridSourcePreview(input),
      applyPixelGrid: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyPixelGrid(input),
      listPixelGridResults: async (input) =>
        await core.listPixelGridResults(input),
      applyIntegerScale: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyIntegerScale(input),
      listIntegerScaleResults: async (input) =>
        await core.listIntegerScaleResults(input),
      integerScalePreview: async (input) =>
        await core.integerScalePreview(input),
      pixelGridPreview: async (input) => await core.pixelGridPreview(input),
      applyPaletteLock: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyPaletteLock(input),
      listPaletteLockResults: async (input) =>
        await core.listPaletteLockResults(input),
      paletteLockPreview: async (input) => await core.paletteLockPreview(input),
    },
    {
      async inspectPng(input) {
        const selected = selectedExport;
        clearExportSelection();
        if (shuttingDown) {
          return { Err: "PROJECT_REQUIRED" };
        }
        if (selected === undefined || selected.projectId !== input.projectId) {
          return { Err: "FILE_REQUIRED" };
        }
        return await core.inspectExportPng(input, selected.file);
      },
    }
  )
);
function selection(message: unknown, type: string, key: string): string | null {
  if (
    typeof message === "object" &&
    message !== null &&
    "type" in message &&
    message.type === type
  ) {
    const value: unknown = Reflect.get(message, key);
    if (typeof value === "string") {
      return value;
    }
  }
  return null;
}

process.parentPort.on("message", (event) => {
  const message: unknown = event.data;
  if (message === "shutdown") {
    shuttingDown = true;
    clearImportSelection();
    clearExportSelection();
    const [reply] = event.ports;
    void (async () => {
      try {
        reply?.postMessage(await core.closeProject(), []);
      } catch {
        reply?.postMessage({ Err: "WORKER_SHUTDOWN_UNCONFIRMED" }, []);
      } finally {
        reply?.close();
      }
    })();
    return;
  }
  if (shuttingDown) {
    return;
  }
  const file = selection(message, "import:select", "file");
  if (file !== null) {
    clearImportSelection();
    const version = importSelectionVersion;
    const [reply] = event.ports;
    void (async () => {
      try {
        const project = await core.currentProject();
        if (
          project !== null &&
          version === importSelectionVersion &&
          !shuttingDown
        ) {
          selectedImport = { file, projectId: project.id };
          reply?.postMessage(true, []);
        } else {
          reply?.postMessage(false, []);
        }
      } catch {
        reply?.postMessage(false, []);
      } finally {
        reply?.close();
      }
    })();
    return;
  }
  const exportFile = selection(message, "export:select", "file");
  if (exportFile !== null) {
    clearExportSelection();
    const version = exportSelectionVersion;
    const [reply] = event.ports;
    void (async () => {
      try {
        const project = await core.currentProject();
        if (
          project !== null &&
          version === exportSelectionVersion &&
          !shuttingDown
        ) {
          selectedExport = { file: exportFile, projectId: project.id };
          reply?.postMessage(true, []);
        } else {
          reply?.postMessage(false, []);
        }
      } catch {
        reply?.postMessage(false, []);
      } finally {
        reply?.close();
      }
    })();
    return;
  }
  const executable = selection(message, "codex:select", "executable");
  const folder = selection(message, "project:select", "folder");
  if (executable !== null || folder !== null) {
    if (executable !== null) {
      selectedExecutable = executable;
      core.clearDiagnosis();
    }
    if (folder !== null) {
      selectedProjectFolder = folder;
    }
    const [reply] = event.ports;
    reply?.postMessage(true, []);
    reply?.close();
    return;
  }
  const [port] = event.ports;
  if (event.data === "connect" && port !== undefined) {
    handler.upgrade(port);
    port.start();
  }
});
