import { RPCHandler } from "@orpc/server/message-port";

import { createRouter } from "./ipc/router";
import { loadCore } from "./native";

const [appVersion, directory] = process.argv.slice(-2);
if (!appVersion || !directory) {
  throw new Error("Missing core worker configuration");
}
const core = loadCore(directory);
const handler = new RPCHandler(createRouter(appVersion, core.coreVersion));
process.parentPort.on("message", (event) => {
  const [port] = event.ports;
  if (event.data === "connect" && port !== undefined) {
    handler.upgrade(port);
    port.start();
  }
});
