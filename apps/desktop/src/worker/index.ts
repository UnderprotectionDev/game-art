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
// Each action owns a separate single-use selection. Closing a project or
// choosing again invalidates any in-flight lookup of the previous project.
function createPngSelection() {
  let selected: { file: string; projectId: string } | undefined;
  let version = 0;
  const clear = () => {
    selected = undefined;
    version += 1;
  };
  return {
    clear,
    consume() {
      const value = selected;
      clear();
      return value;
    },
    async select(file: string) {
      clear();
      const selectingVersion = version;
      const result = await core.currentProject();
      const project = "Ok" in result ? result.Ok : null;
      if (project === null || selectingVersion !== version || shuttingDown) {
        return false;
      }
      selected = { file, projectId: project.id };
      return true;
    },
  };
}
const importSelection = createPngSelection();
const exportSelection = createPngSelection();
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
        importSelection.clear();
        exportSelection.clear();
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
      approve: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.approveCandidate(input),
      async importPng(input) {
        const selected = importSelection.consume();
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
      inspectBackground: async (input) => await core.inspectBackground(input),
      applyBackground: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyBackground(input),
      previewAlphaThreshold: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.previewAlphaThreshold(input),
      applyAlphaThreshold: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyAlphaThreshold(input),
      listBackgroundResults: async (input) =>
        await core.listBackgroundResults(input),
      backgroundPreview: async (input) => await core.backgroundPreview(input),
      previewCleanup: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.previewCleanup(input),
      undoCleanup: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.undoCleanup(input),
      applyCleanup: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyCleanup(input),
      listCleanupResults: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.listCleanupResults(input),
      previewColorVariant: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.previewColorVariant(input),
      applyColorVariant: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyColorVariant(input),
      listColorVariants: async (input) => await core.listColorVariants(input),
      colorVariantPreview: async (input) =>
        await core.colorVariantPreview(input),
      inspectPixelGrid: async (input) => await core.inspectPixelGrid(input),
      gridInputPreview: async (input) => await core.gridInputPreview(input),
      previewPixelGrid: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.previewPixelGrid(input),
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
      previewPaletteRemap: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.previewPaletteRemap(input),
      applyPaletteRemap: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyPaletteRemap(input),
      listPaletteRemapResults: async (input) =>
        await core.listPaletteRemapResults(input),
      paletteRemapPreview: async (input) =>
        await core.paletteRemapPreview(input),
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
        const selected = exportSelection.consume();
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
    importSelection.clear();
    exportSelection.clear();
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
  const importFile = selection(message, "import:select", "file");
  const exportFile = selection(message, "export:select", "file");
  const selectedFile = importFile ?? exportFile;
  if (selectedFile !== null) {
    const slot = importFile === null ? exportSelection : importSelection;
    const [reply] = event.ports;
    void (async () => {
      try {
        const accepted = await slot.select(selectedFile);
        reply?.postMessage(accepted, []);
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
