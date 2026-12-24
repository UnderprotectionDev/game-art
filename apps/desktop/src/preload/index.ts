import type {
  ExportDestinationInput,
  ExportReceiptInput,
} from "@gameartcraft/contracts";
import { contextBridge, ipcRenderer } from "electron";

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
  chooseExportPng: async (): Promise<string | null> => {
    const result: unknown = await ipcRenderer.invoke("export:choose-png");
    return typeof result === "string" ? result : null;
  },
  chooseImportPng: async (): Promise<string | null> => {
    const result: unknown = await ipcRenderer.invoke("import:choose-png");
    return typeof result === "string" ? result : null;
  },
  showProjectFolder: async (): Promise<boolean> =>
    (await ipcRenderer.invoke("project:show-folder")) === true,
  chooseProjectFolder: async (): Promise<string | null> => {
    const result: unknown = await ipcRenderer.invoke("project:choose-folder");
    return typeof result === "string" ? result : null;
  },
  chooseCodexExecutable: async (): Promise<boolean> =>
    (await ipcRenderer.invoke("codex:choose-executable")) === true,
});
