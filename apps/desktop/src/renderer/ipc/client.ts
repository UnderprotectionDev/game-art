import type { contract } from "@gameartcraft/contracts";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/message-port";
import type { ContractRouterClient } from "@orpc/contract";

export function subscribeToCore(
  listener: (client: ContractRouterClient<typeof contract>) => void
) {
  let currentPort: MessagePort | undefined;
  const receive = (event: MessageEvent) => {
    const [port] = event.ports;
    if (
      event.source !== window ||
      event.data !== "core:port" ||
      port === undefined
    ) {
      return;
    }
    currentPort?.close();
    currentPort = port;
    currentPort.start();
    listener(createORPCClient(new RPCLink({ port: currentPort })));
  };
  window.addEventListener("message", receive);
  window.postMessage("core:connect", "*");
  return () => {
    window.removeEventListener("message", receive);
    currentPort?.close();
  };
}
