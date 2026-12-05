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
const handler = new RPCHandler(
  createRouter(
    appVersion,
    core.coreVersion,
    async () => await core.diagnoseCodex(selectedExecutable),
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
        selectedProjectFolder === undefined
          ? { Err: "FOLDER_REQUIRED" }
          : await core.createProject(selectedProjectFolder, name),
      current: async () => await core.currentProject(),
      open: async () =>
        selectedProjectFolder === undefined
          ? { Err: "FOLDER_REQUIRED" }
          : await core.openProject(selectedProjectFolder),
      close: async () => {
        selectedProjectFolder = undefined;
        return await core.closeProject();
      },
    }
  )
);
process.parentPort.on("message", (event) => {
  const message: unknown = event.data;
  if (
    typeof message === "object" &&
    message !== null &&
    "type" in message &&
    message.type === "codex:select" &&
    "executable" in message &&
    typeof message.executable === "string"
  ) {
    selectedExecutable = message.executable;
    const [reply] = event.ports;
    reply?.postMessage(true, []);
    reply?.close();
    return;
  }
  if (
    typeof message === "object" &&
    message !== null &&
    "type" in message &&
    message.type === "project:select" &&
    "folder" in message &&
    typeof message.folder === "string"
  ) {
    selectedProjectFolder = message.folder;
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
