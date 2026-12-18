// Throwaway state workbench (delete the whole `_states` folder when done).
// A fake oRPC client: each state answers the calls it cares about; every
// other call stays pending, so loading states hold still.
import type { contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";

import type { CoreQueryUtils } from "../../ipc/client";

export type Handler = (input: never) => unknown;
export type Handlers = Record<string, Handler>;

export async function pending() {
  return await Promise.withResolvers<never>().promise;
}
export const fail = (code: string) => () => {
  throw new ORPCError(code);
};

type Client = ContractRouterClient<typeof contract>;

const target = () => null;

function proxy(handlers: Handlers, path: string[]): unknown {
  return new Proxy(target, {
    get: (_target, key) =>
      typeof key === "string" && key !== "then"
        ? proxy(handlers, [...path, key])
        : undefined,
    apply: async (_target, _this, args: unknown[]) => {
      const name = path.join(".");
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Inputs are typed at the client boundary below.
      const handler = handlers[name] as
        | ((input: unknown) => unknown)
        | undefined;
      if (handler === undefined) {
        // eslint-disable-next-line no-console
        console.info(`[states] pending ${name}`);
        return await pending();
      }
      await Promise.resolve();
      return await handler(args[0]);
    },
  });
}

export function mockCore(handlers: Handlers, key: string): CoreQueryUtils {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The audit proxy dispatches each client call by procedure name.
  return createTanstackQueryUtils(proxy(handlers, []) as Client, {
    path: ["states", key],
  });
}
