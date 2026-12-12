import { writePngInputSchema } from "@gameartcraft/contracts";
import type { WritePngInput } from "@gameartcraft/contracts";
import { dialog, ipcMain, MessageChannelMain, shell } from "electron";
import type { BrowserWindow, MessagePortMain } from "electron";

export function installConnection(
  window: BrowserWindow,
  url: string,
  connect: (port: MessagePortMain) => void,
  selectCodexExecutable: (executable: string) => Promise<boolean>,
  selectProjectFolder: (folder: string) => Promise<boolean>,
  selectImportPng: (file: string) => Promise<boolean>,
  selectExportPng: (file: string) => Promise<boolean>,
  currentFolder: () => Promise<string | null>,
  chooseExportDestination: (input: WritePngInput) => Promise<string | null>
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
  ipcMain.on("core:connect", request);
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
  ipcMain.handle(
    "export:choose-png",
    choosePng("Open exported PNG", selectExportPng)
  );
  ipcMain.handle("export:choose-destination", async (event, input: unknown) => {
    if (!isTrustedSender(event)) {
      return null;
    }
    const revision = writePngInputSchema.parse(input);
    return await chooseExportDestination(revision);
  });
  window.once("closed", () => {
    ipcMain.removeListener("core:connect", request);
    ipcMain.removeHandler("codex:choose-executable");
    ipcMain.removeHandler("project:choose-folder");
    ipcMain.removeHandler("project:show-folder");
    ipcMain.removeHandler("import:choose-png");
    ipcMain.removeHandler("export:choose-png");
    ipcMain.removeHandler("export:choose-destination");
  });
  return sendPort;
}
