import type { contract } from "@gameartcraft/contracts";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/message-port";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import type { RouterUtils } from "@orpc/tanstack-query";

import { withActionIds } from "./action-id";

export type CoreQueryUtils = RouterUtils<ContractRouterClient<typeof contract>>;

// Each port gets its own key prefix, so a reconnected worker never reuses
// cached results from the previous connection.
export function subscribeToCore(
  listener: (status: CoreQueryUtils | "disconnected" | "failed") => void
) {
  let currentPort: MessagePort | undefined;
  let connection = 0;
  const receive = (event: MessageEvent) => {
    if (event.source !== window) {
      return;
    }
    if (event.data === "core:disconnected" || event.data === "core:failed") {
      currentPort?.close();
      currentPort = undefined;
      listener(event.data === "core:failed" ? "failed" : "disconnected");
      return;
    }
    const [port] = event.ports;
    if (event.data !== "core:port" || port === undefined) {
      return;
    }
    currentPort?.close();
    currentPort = port;
    // Registered before RPCLink rejects its pending calls, so a worker exit
    // reads as a disconnect and never as a failed check.
    port.addEventListener("close", () => {
      if (port === currentPort) {
        currentPort = undefined;
        listener("disconnected");
      }
    });
    currentPort.start();
    connection += 1;
    const client: ContractRouterClient<typeof contract> = createORPCClient(
      withActionIds(new RPCLink({ port: currentPort }))
    );
    listener(
      createTanstackQueryUtils(client, { path: ["core", `${connection}`] })
    );
  };
  window.addEventListener("message", receive);
  window.postMessage("core:connect", "*");
  return () => {
    window.removeEventListener("message", receive);
    currentPort?.close();
  };
}
