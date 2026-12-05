import type {
  CodexDiagnosis,
  CodexLoginStatus,
  ProjectCreationResult,
  projectSchema,
} from "@gameartcraft/contracts";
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
  },
  projects: {
    create: (name: string) => Promise<ProjectCreationResult>;
    current: () => ReturnType<typeof projectSchema.parse> | null;
    open: () => Promise<ProjectCreationResult>;
    close: () => null;
  }
) {
  const os = implement(contract);
  return os.router({
    projects: {
      current: os.projects.current.handler(projects.current),
      open: os.projects.open.handler(async ({ errors }) => {
        const result = await projects.open();
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      close: os.projects.close.handler(projects.close),
      create: os.projects.create.handler(async ({ input, errors }) => {
        const result = await projects.create(input.name);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
    },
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
