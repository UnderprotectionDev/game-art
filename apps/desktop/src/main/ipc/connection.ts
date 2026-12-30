import { lstat, realpath } from "node:fs/promises";
import { extname, isAbsolute, toNamespacedPath } from "node:path";

import {
  exportDestinationInputSchema,
  exportReceiptInputSchema,
  godotDeliveryInputSchema,
  godotUiKitFileInputSchema,
} from "@gameartcraft/contracts";
import type {
  ExportDestination,
  ExportDestinationInput,
  ExportReceiptInput,
  ExportReceiptDestination,
  GodotDeliveryInput,
  GodotUiKitFileInput,
} from "@gameartcraft/contracts";
import { dialog, ipcMain, MessageChannelMain, shell } from "electron";
import type { BrowserWindow, MessagePortMain } from "electron";

import type { DesktopStateStore } from "../state/desktop-state";

/** Only an ordinary file whose own path the core named is shown. */
async function ordinaryFile(file: string) {
  try {
    const stats = await lstat(file);
    if (!stats.isFile()) {
      return null;
    }
    // Rust canonicalize keeps the Windows namespace prefix that Node strips.
    const canonical = await realpath(file);
    return canonical === file || toNamespacedPath(canonical) === file
      ? canonical
      : null;
  } catch {
    return null;
  }
}

async function showFileInFolder(file: string) {
  const ordinary = await ordinaryFile(file);
  if (ordinary === null) {
    return false;
  }
  shell.showItemInFolder(ordinary);
  return true;
}

export function installConnection(
  window: BrowserWindow,
  url: string,
  connect: (port: MessagePortMain) => void,
  connected: () => void,
  selectCodexExecutable: (executable: string) => Promise<boolean>,
  selectProjectFolder: (folder: string) => Promise<boolean>,
  selectImportPng: (file: string) => Promise<boolean>,
  selectExportPng: (file: string) => Promise<boolean>,
  selectGodotRoot: (folder: string) => Promise<boolean>,
  currentFolder: () => Promise<string | null>,
  chooseExportDestination: (
    input: ExportDestinationInput
  ) => Promise<ExportDestination | null>,
  getExportReceipt: (
    input: ExportReceiptInput
  ) => Promise<ExportReceiptDestination | null>,
  getGodotDeliveryPath: (input: GodotDeliveryInput) => Promise<string | null>,
  getUiKitPicturePath: (input: GodotUiKitFileInput) => Promise<string | null>,
  desktopState: DesktopStateStore,
  notifyJobFinished: (notice: unknown) => boolean
) {
  const sendPort = () => {
    if (window.isDestroyed() || window.webContents.getURL() !== url) {
      return;
    }
    const { port1, port2 } = new MessageChannelMain();
    connect(port1);
    window.webContents.postMessage("core:port", null, [port2]);
  };
  const isTrustedSender = (
    event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent
  ) =>
    event.sender === window.webContents &&
    event.senderFrame === window.webContents.mainFrame &&
    event.senderFrame.url === url;
  const request = (event: Electron.IpcMainEvent) => {
    if (isTrustedSender(event)) {
      sendPort();
    }
  };
  const acknowledge = (event: Electron.IpcMainEvent) => {
    if (isTrustedSender(event)) {
      connected();
    }
  };
  ipcMain.on("core:connect", request);
  ipcMain.on("core:connected", acknowledge);
  ipcMain.handle("codex:choose-executable", async (event) => {
    if (!isTrustedSender(event)) {
      return false;
    }
    const result = await dialog.showOpenDialog(window, {
      title: "Choose Codex executable",
      properties: ["openFile"],
    });
    const [executable] = result.filePaths;
    if (result.canceled || executable === undefined) {
      return false;
    }
    return await selectCodexExecutable(executable);
  });
  ipcMain.handle(
    "job:finished",
    (event, notice: unknown) =>
      isTrustedSender(event) && notifyJobFinished(notice)
  );
  ipcMain.handle("project:show-folder", async (event) => {
    if (!isTrustedSender(event)) {
      return false;
    }
    const folder = await currentFolder();
    if (folder === null || folder.length === 0) {
      return false;
    }
    return (await shell.openPath(folder)) === "";
  });
  // The renderer may only name folders the user already picked or opened here.
  let chosenFolder: string | undefined;
  ipcMain.handle("project:select-folder", async (event, folder: unknown) => {
    if (
      !isTrustedSender(event) ||
      typeof folder !== "string" ||
      (folder !== chosenFolder && !desktopState.isRecent(folder))
    ) {
      return null;
    }
    if (!(await selectProjectFolder(folder))) {
      throw new Error("Core folder selection unavailable");
    }
    return folder;
  });
  ipcMain.handle("project:recent", (event) =>
    isTrustedSender(event) ? desktopState.recentProjects() : []
  );
  ipcMain.handle("project:forget-recent", (event, folder: unknown) => {
    if (!isTrustedSender(event) || typeof folder !== "string") {
      return [];
    }
    desktopState.forget(folder);
    return desktopState.recentProjects();
  });
  ipcMain.handle("project:choose-folder", async (event) => {
    if (!isTrustedSender(event)) {
      return null;
    }
    const result = await dialog.showOpenDialog(window, {
      title: "Choose project folder",
      properties: ["openDirectory", "createDirectory"],
    });
    const [folder] = result.filePaths;
    if (result.canceled || folder === undefined) {
      return null;
    }
    if (!(await selectProjectFolder(folder))) {
      throw new Error("Core folder selection unavailable");
    }
    chosenFolder = folder;
    return folder;
  });
  const choosePng =
    (title: string, select: (file: string) => Promise<boolean>) =>
    async (event: Electron.IpcMainInvokeEvent) => {
      if (!isTrustedSender(event)) {
        return null;
      }
      const result = await dialog.showOpenDialog(window, {
        title,
        properties: ["openFile"],
        filters: [{ name: "PNG images", extensions: ["png"] }],
      });
      const [file] = result.filePaths;
      if (
        result.canceled ||
        file === undefined ||
        result.filePaths.length !== 1
      ) {
        return null;
      }
      if (!(await select(file))) {
        throw new Error("Core PNG selection unavailable");
      }
      return file;
    };
  ipcMain.handle("import:choose-png", choosePng("Import PNG", selectImportPng));
  ipcMain.handle("import:drop-png", async (event, file: unknown) => {
    if (
      !isTrustedSender(event) ||
      typeof file !== "string" ||
      !isAbsolute(file) ||
      extname(file).toLowerCase() !== ".png"
    ) {
      return null;
    }
    if (!(await selectImportPng(file))) {
      throw new Error("Core PNG selection unavailable");
    }
    return file;
  });
  ipcMain.handle(
    "export:choose-png",
    choosePng("Open exported PNG", selectExportPng)
  );
  ipcMain.handle("godot:choose-root", async (event) => {
    if (!isTrustedSender(event)) {
      return null;
    }
    const result = await dialog.showOpenDialog(window, {
      title: "Choose Godot project folder",
      properties: ["openDirectory"],
    });
    const [folder] = result.filePaths;
    if (result.canceled || folder === undefined) {
      return null;
    }
    if (!(await selectGodotRoot(folder))) {
      throw new Error("Core Godot folder selection unavailable");
    }
    return folder;
  });
  ipcMain.handle("export:choose-destination", async (event, input: unknown) => {
    if (!isTrustedSender(event)) {
      return null;
    }
    const revision = exportDestinationInputSchema.parse(input);
    return await chooseExportDestination(revision);
  });
  ipcMain.handle("export:show-in-folder", async (event, input: unknown) => {
    if (!isTrustedSender(event)) {
      return false;
    }
    const receipt = await getExportReceipt(
      exportReceiptInputSchema.parse(input)
    );
    return receipt !== null && (await showFileInFolder(receipt.path));
  });
  ipcMain.handle("godot:show-delivery", async (event, input: unknown) => {
    if (!isTrustedSender(event)) {
      return false;
    }
    const path = await getGodotDeliveryPath(
      godotDeliveryInputSchema.parse(input)
    );
    return path !== null && (await showFileInFolder(path));
  });
  ipcMain.handle("godot:open-ui-kit-picture", async (event, input: unknown) => {
    if (!isTrustedSender(event)) {
      return false;
    }
    const path = await getUiKitPicturePath(
      godotUiKitFileInputSchema.parse(input)
    );
    const picture = path === null ? null : await ordinaryFile(path);
    return picture !== null && (await shell.openPath(picture)) === "";
  });
  window.once("closed", () => {
    ipcMain.removeListener("core:connect", request);
    ipcMain.removeListener("core:connected", acknowledge);
    ipcMain.removeHandler("codex:choose-executable");
    ipcMain.removeHandler("job:finished");
    ipcMain.removeHandler("project:choose-folder");
    ipcMain.removeHandler("project:select-folder");
    ipcMain.removeHandler("project:recent");
    ipcMain.removeHandler("project:forget-recent");
    ipcMain.removeHandler("project:show-folder");
    ipcMain.removeHandler("import:choose-png");
    ipcMain.removeHandler("import:drop-png");
    ipcMain.removeHandler("export:choose-png");
    ipcMain.removeHandler("export:choose-destination");
    ipcMain.removeHandler("godot:choose-root");
    ipcMain.removeHandler("export:show-in-folder");
    ipcMain.removeHandler("godot:show-delivery");
    ipcMain.removeHandler("godot:open-ui-kit-picture");
  });
  return sendPort;
}
