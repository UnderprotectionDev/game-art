import { contract } from "@gameartcraft/contracts";
import { implement } from "@orpc/server";

export function createRouter(appVersion: string, coreVersion: () => string) {
  const os = implement(contract);
  return os.router({
    version: os.version.handler(() => ({
      appVersion,
      coreVersion: coreVersion(),
    })),
  });
}
