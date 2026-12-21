// Throwaway state workbench: AI Connection page and its status bar entry,
// inside the real project shell.
import type { CodexDiagnosis, UsageLimit } from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";

import { ConnectionDiagnostics } from "../../ai-connection/ui/connection-diagnostics";
import { connectionStatus } from "../../ai-connection/ui/connection-status";
import { useConnection } from "../../ai-connection/ui/use-connection";
import { usageLimitOptions } from "../../jobs/ui/job-queries";
import { ProjectCreation } from "../../projects/ui/project-creation";
import { diagnosisBase, project } from "../fixtures";
import { mockCore, pending } from "../mock-core";
import type { Handlers } from "../mock-core";
import { click } from "../play";
import type { Scene, StateDef } from "../workbench";

function Shell({ stateId, handlers }: { stateId: string; handlers: Handlers }) {
  const core = mockCore(
    {
      "projects.current": () => project,
      "jobs.list": () => [],
      "jobs.usageLimit": () => ({ state: "available" }),
      "library.list": () => [],
      "codex.enabled": () => true,
      ...handlers,
    },
    stateId
  );
  const connection = useConnection(core.codex, async () => await pending());
  const usage = useQuery(usageLimitOptions(core.jobs));
  const usageStatus = usage.isError ? undefined : usage.data;
  return (
    <main className="app-root">
      <ProjectCreation
        projects={core.projects}
        jobs={core.jobs}
        chooseFolder={async () => await pending()}
        codexStatus={connectionStatus(connection, usageStatus)}
        version={{ appVersion: "0.4.0", coreVersion: "0.4.0" }}
        renderConnection={(open, backLabel, onBack) => (
          <ConnectionDiagnostics
            state={connection}
            jobs={core.jobs}
            usage={usageStatus}
            usageError={usage.isError}
            project={open}
            backLabel={backLabel}
            onBack={onBack}
          />
        )}
        renderWorkspace={() => <div className="workspace-surfaces" />}
      />
    </main>
  );
}

const openConnection = async (root: HTMLElement) => {
  await click(root, ".workbench-connection-link");
};

function diagnosis(fields: Partial<CodexDiagnosis>): CodexDiagnosis {
  const status = fields.status ?? diagnosisBase.status;
  // The core derives canSignIn from the status.
  const canSignIn = ["noSession", "apiKeySession", "sessionExpired"].includes(
    status
  );
  return { ...diagnosisBase, ...fields, canSignIn };
}

const checked = (value: CodexDiagnosis, extra: Handlers = {}): Handlers => ({
  "codex.diagnose": () => value,
  "codex.currentDiagnosis": () => value,
  ...extra,
});

const { runtime, usage: defaultUsage } = diagnosisBase;
if (
  runtime === undefined ||
  !defaultUsage?.primary ||
  !defaultUsage.secondary
) {
  throw new Error(
    "Connection fixture requires runtime details and both usage windows"
  );
}

const signedOut = {
  runtime: { ...runtime, accountEmail: null, accountPlan: null },
  usage: undefined,
  imageGenerationCapability: null,
  imageToolStatus: "unknown" as const,
  imageToolObservedAt: undefined,
};
const broken = {
  ...signedOut,
  version: null,
};

const state = (
  group: string,
  id: string,
  label: string,
  handlers: Handlers,
  online = true
): StateDef => ({
  id,
  label,
  group,
  online,
  render: () => <Shell stateId={id} handlers={handlers} />,
  play: openConnection,
});

const usage = (value: UsageLimit): Handlers => ({
  "jobs.usageLimit": () => value,
});

export const connectionScene: Scene = {
  id: "connection",
  title: "AI Connection",
  width: 1440,
  height: 900,
  states: [
    state("Checking", "checking", "Checking", {
      "codex.diagnose": pending,
      "codex.currentDiagnosis": () => null,
    }),
    state("Checking", "diagnostic-unavailable", "Diagnostic unavailable", {
      "codex.diagnose": () => {
        throw new Error("worker closed");
      },
      "codex.currentDiagnosis": () => null,
    }),
    state("Checking", "disabled", "Codex turned off", {
      "codex.enabled": () => false,
      "codex.currentDiagnosis": () => null,
    }),
    state("Checking", "offline", "Offline", checked(diagnosis({})), false),
    state(
      "Ready",
      "connected",
      "Connected, tool verified",
      checked(diagnosis({}))
    ),
    state(
      "Ready",
      "first-generation",
      "Connected, tool not verified",
      checked(
        diagnosis({
          imageToolStatus: "unknown",
          imageToolObservedAt: undefined,
        })
      )
    ),
    state(
      "Ready",
      "high-usage",
      "Usage nearly used up",
      checked(
        diagnosis({
          usage: {
            primary: {
              ...defaultUsage.primary,
              usedPercent: 96,
            },
            secondary: {
              ...defaultUsage.secondary,
              usedPercent: 88,
            },
          },
        })
      )
    ),
    state(
      "Usage limit",
      "limit-reached",
      "Usage limit reached",
      checked(
        diagnosis({}),
        usage({
          state: "blocked",
          resetsAt: Math.floor(Date.now() / 1000) + 2 * 3600,
        })
      )
    ),
    state(
      "Usage limit",
      "continue-required",
      "Continue required",
      checked(diagnosis({}), usage({ state: "awaitingContinuation" }))
    ),
    state(
      "Image tool",
      "tool-unavailable",
      "Image tool unavailable",
      checked(diagnosis({ imageToolStatus: "unavailable" }))
    ),
    state(
      "Image tool",
      "capability-check",
      "Capability check needed",
      checked(diagnosis({ capabilityCheckFailed: true }))
    ),
    state(
      "Account",
      "not-signed-in",
      "Not signed in",
      checked(diagnosis({ status: "noSession", ...signedOut }))
    ),
    state(
      "Account",
      "api-key",
      "API key sign-in",
      checked(diagnosis({ status: "apiKeySession", ...signedOut }))
    ),
    state(
      "Account",
      "wrong-account",
      "Wrong account type",
      checked(diagnosis({ status: "unsupportedAccount", ...signedOut }))
    ),
    state(
      "Account",
      "expired",
      "Sign-in expired",
      checked(diagnosis({ status: "sessionExpired", ...signedOut }))
    ),
    state(
      "Account",
      "account-check-failed",
      "Account check failed",
      checked(diagnosis({ status: "accountCheckFailed", ...signedOut }))
    ),
    state(
      "Codex app",
      "not-found",
      "Codex not found",
      checked(
        diagnosis({ status: "missingExecutable", ...broken, executable: null })
      )
    ),
    state(
      "Codex app",
      "protocol",
      "Protocol incompatible",
      checked(
        diagnosis({
          status: "incompatibleProtocol",
          ...broken,
          version: "0.38.2",
        })
      )
    ),
    state(
      "Codex app",
      "launch-failed",
      "Launch failed",
      checked(diagnosis({ status: "launchFailed", ...broken }))
    ),
    state(
      "Codex app",
      "initialize-failed",
      "Initialize failed",
      checked(diagnosis({ status: "initializeFailed", ...broken }))
    ),
    state(
      "Codex app",
      "process-exited",
      "App-server closed",
      checked(diagnosis({ status: "processExited", ...broken }))
    ),
  ],
};
