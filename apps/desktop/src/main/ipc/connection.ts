import { ipcMain, MessageChannelMain } from "electron";
import type { BrowserWindow, MessagePortMain } from "electron";

export function installConnection(
  window: BrowserWindow,
  url: string,
  connect: (port: MessagePortMain) => void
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
  window.once("closed", () => {
    ipcMain.removeListener("core:connect", request);
  });
  return sendPort;
}
