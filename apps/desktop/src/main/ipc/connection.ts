import { dialog, ipcMain, MessageChannelMain } from "electron";
import type { BrowserWindow, MessagePortMain } from "electron";

export function installConnection(
  window: BrowserWindow,
  url: string,
  connect: (port: MessagePortMain) => void,
  selectCodexExecutable: (executable: string) => Promise<boolean>,
  selectProjectFolder: (folder: string) => Promise<boolean>
) {
  const sendPort = () => {
    if (window.isDestroyed() || window.webContents.getURL() !== url) {
      return;
    }
    const { port1, port2 } = new MessageChannelMain();
    connect(port1);
    window.webContents.postMessage("core:port", null, [port2]);
  };
  const request = (event: Electron.IpcMainEvent) => {
    if (
      event.sender === window.webContents &&
      event.senderFrame === window.webContents.mainFrame &&
      event.senderFrame.url === url
    ) {
      sendPort();
    }
  };
  ipcMain.on("core:connect", request);
  ipcMain.handle("codex:choose-executable", async (event) => {
    if (
      event.sender !== window.webContents ||
      event.senderFrame !== window.webContents.mainFrame ||
      event.senderFrame.url !== url
    ) {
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
  ipcMain.handle("project:choose-folder", async (event) => {
    if (
      event.sender !== window.webContents ||
      event.senderFrame !== window.webContents.mainFrame ||
      event.senderFrame.url !== url
    ) {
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
  window.once("closed", () => {
    ipcMain.removeListener("core:connect", request);
    ipcMain.removeHandler("codex:choose-executable");
    ipcMain.removeHandler("project:choose-folder");
  });
  return sendPort;
}
