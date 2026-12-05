import { contextBridge, ipcRenderer } from "electron";

ipcRenderer.on("core:port", (event) => {
  window.postMessage("core:port", "*", event.ports);
});
window.addEventListener("message", (event) => {
  if (event.source === window && event.data === "core:connect") {
    ipcRenderer.send("core:connect");
  }
});

contextBridge.exposeInMainWorld("gameArtCraftDesktop", {
  chooseCodexExecutable: async (): Promise<boolean> =>
    (await ipcRenderer.invoke("codex:choose-executable")) === true,
});
