import type { CodexDiagnosis } from "@gameartcraft/contracts";
import { contract } from "@gameartcraft/contracts";
import { implement } from "@orpc/server";

export function createRouter(
  appVersion: string,
  coreVersion: () => string,
  diagnoseCodex: () => Promise<CodexDiagnosis>
) {
  const os = implement(contract);
  return os.router({
    codex: { diagnose: os.codex.diagnose.handler(diagnoseCodex) },
    version: os.version.handler(() => ({
      appVersion,
      coreVersion: coreVersion(),
    })),
  });
}
