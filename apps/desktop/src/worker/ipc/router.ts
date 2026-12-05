import type { CodexDiagnosis, CodexLoginStatus } from "@gameartcraft/contracts";
import { contract } from "@gameartcraft/contracts";
import { implement } from "@orpc/server";

export function createRouter(
  appVersion: string,
  coreVersion: () => string,
  diagnoseCodex: () => Promise<CodexDiagnosis>,
  login: {
    start: () => Promise<
      | { browserOpened: true; status: CodexLoginStatus }
      | { browserOpened: false }
    >;
    status: () => CodexLoginStatus;
    cancel: () => CodexLoginStatus;
  }
) {
  const os = implement(contract);
  return os.router({
    codex: {
      diagnose: os.codex.diagnose.handler(diagnoseCodex),
      startLogin: os.codex.startLogin.handler(async ({ errors }) => {
        const started = await login.start();
        if (!started.browserOpened) {
          throw errors.BROWSER_UNAVAILABLE();
        }
        return started.status;
      }),
      loginStatus: os.codex.loginStatus.handler(login.status),
      cancelLogin: os.codex.cancelLogin.handler(login.cancel),
    },
    version: os.version.handler(() => ({
      appVersion,
      coreVersion: coreVersion(),
    })),
  });
}
