import type {
  ExportDestinationInput,
  ExportReceiptInput,
  GodotDeliveryInput,
  GodotUiKitFileInput,
  JobNotice,
} from "@gameartcraft/contracts";
import { contextBridge, ipcRenderer, webUtils } from "electron";

ipcRenderer.on("core:port", (event) => {
  window.postMessage("core:port", "*", event.ports);
});
ipcRenderer.on("core:disconnected", () => {
  window.postMessage("core:disconnected", "*");
});
ipcRenderer.on("core:failed", () => {
  window.postMessage("core:failed", "*");
});
ipcRenderer.on("app:confirm-quit", (event, impact: unknown) => {
  window.postMessage({ type: "app:confirm-quit", impact }, "*", event.ports);
});
ipcRenderer.on("app:command", (_event, command: unknown) => {
  window.postMessage({ type: "app:command", command }, "*");
});
window.addEventListener("message", (event: MessageEvent<unknown>) => {
  if (
    event.source === window &&
    (event.data === "core:connect" || event.data === "core:connected")
  ) {
    ipcRenderer.send(event.data);
  }
});

contextBridge.exposeInMainWorld("gameArtCraftDesktop", {
  chooseExportDestination: async (input: ExportDestinationInput) => {
    const result: unknown = await ipcRenderer.invoke(
      "export:choose-destination",
      input
    );
    return result;
  },
  showExportInFolder: async (input: ExportReceiptInput): Promise<boolean> =>
    (await ipcRenderer.invoke("export:show-in-folder", input)) === true,
  showGodotDelivery: async (input: GodotDeliveryInput): Promise<boolean> =>
    (await ipcRenderer.invoke("godot:show-delivery", input)) === true,
  openGodotUiKitPicture: async (input: GodotUiKitFileInput): Promise<boolean> =>
    (await ipcRenderer.invoke("godot:open-ui-kit-picture", input)) === true,
  chooseExportPng: async (): Promise<string | null> => {
    const result: unknown = await ipcRenderer.invoke("export:choose-png");
    return typeof result === "string" ? result : null;
  },
  chooseGodotRoot: async (): Promise<string | null> => {
    const result: unknown = await ipcRenderer.invoke("godot:choose-root");
    return typeof result === "string" ? result : null;
  },
  chooseImportPng: async (): Promise<string | null> => {
    const result: unknown = await ipcRenderer.invoke("import:choose-png");
    return typeof result === "string" ? result : null;
  },
  // Only a real dropped or picked file has a path; the page cannot make one up.
  dropImportPng: async (file: File): Promise<string | null> => {
    const result: unknown = await ipcRenderer.invoke(
      "import:drop-png",
      webUtils.getPathForFile(file)
    );
    return typeof result === "string" ? result : null;
  },
  showProjectFolder: async (): Promise<boolean> =>
    (await ipcRenderer.invoke("project:show-folder")) === true,
  chooseProjectFolder: async (): Promise<string | null> => {
    const result: unknown = await ipcRenderer.invoke("project:choose-folder");
    return typeof result === "string" ? result : null;
  },
  selectProjectFolder: async (folder: string): Promise<string | null> => {
    const result: unknown = await ipcRenderer.invoke(
      "project:select-folder",
      folder
    );
    return typeof result === "string" ? result : null;
  },
  recentProjects: async (): Promise<unknown> =>
    await ipcRenderer.invoke("project:recent"),
  forgetRecentProject: async (folder: string): Promise<unknown> =>
    await ipcRenderer.invoke("project:forget-recent", folder),
  notifyJobFinished: async (notice: JobNotice): Promise<boolean> =>
    (await ipcRenderer.invoke("job:finished", notice)) === true,
  chooseCodexExecutable: async (): Promise<boolean> =>
    (await ipcRenderer.invoke("codex:choose-executable")) === true,
});
