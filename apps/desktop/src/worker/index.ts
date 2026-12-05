import { RPCHandler } from "@orpc/server/message-port";

import { createRouter } from "./ipc/router";
import { loadCore } from "./native";

const [appVersion, directory] = process.argv.slice(-2);
if (!appVersion || !directory) {
  throw new Error("Missing core worker configuration");
}
const core = loadCore(directory);
let selectedExecutable: string | undefined;
const handler = new RPCHandler(
  createRouter(
    appVersion,
    core.coreVersion,
    async () => await core.diagnoseCodex(selectedExecutable)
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
  const [port] = event.ports;
  if (event.data === "connect" && port !== undefined) {
    handler.upgrade(port);
    port.start();
  }
});
