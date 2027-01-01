import type {
  CodexDiagnosis,
  Project,
  UsageLimit,
} from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import { Progress } from "@gameartcraft/ui/components/progress";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import { Switch } from "@gameartcraft/ui/components/switch";
import { formatClock, formatDateTime } from "@gameartcraft/ui/lib/data-format";
import {
  ChevronLeftIcon,
  CopyIcon,
  EyeIcon,
  FolderIcon,
  RefreshCwIcon,
} from "lucide-react";
import { useRef, useState } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import {
  allowsGeneration,
  generationAvailability,
} from "../../generation/ui/generation-availability";
import { jobErrorMessage } from "../../jobs/ui/job-queries";
import { UsageLimitNotice } from "../../jobs/ui/usage-limit-notice";
import { DiagnosticRows, StatusGlyph } from "./components/diagnostic-rows";
import { PathValue } from "./components/path-value";
import { UsagePanel } from "./components/usage-panel";
import {
  connectionStatus,
  diagnosisStatuses,
  formatPlan,
  imageToolUnverified,
} from "./connection-status";
import type { ConnectionState } from "./use-connection";
import { displayedDiagnosis } from "./use-connection";

const codexLogo = new URL("../../../assets/codex.svg", import.meta.url).href;

function description(state: ConnectionState) {
  if (state.enabled === false) {
    return "Codex is disabled. New AI work is unavailable; local editing still works.";
  }
  if (!state.online) {
    return "You're offline. Recheck when the network returns. Your project and local editing remain available.";
  }
  if (state.checking && state.lastChecked === undefined) {
    return "Checking the Codex installation, app-server, account and capability. Your project and local editing stay available.";
  }
  if (state.failed && !state.checking) {
    return "Core diagnostic unavailable. Recheck the connection.";
  }
  const d = displayedDiagnosis(state);
  if (!d) {
    return "Recheck the connection.";
  }
  if (d.status !== "chatgptSession") {
    return diagnosisStatuses[d.status].message;
  }
  if (d.capabilityCheckFailed) {
    return "ChatGPT session detected. Could not check general image capability. Recheck before generation.";
  }
  if (
    d.imageToolStatus === "unavailable" ||
    d.imageGenerationCapability === false
  ) {
    return "Codex is connected, but the image tool is unavailable. Generation and AI Edit are unavailable. Local editing still works.";
  }
  if (d.imageGenerationCapability === true && d.imageToolStatus === "unknown") {
    return `ChatGPT session detected. ${imageToolUnverified}`;
  }
  if (d.imageToolStatus === "verified") {
    return "Image tool verified in a turn. Availability is not guaranteed in every turn.";
  }
  return "ChatGPT session detected. Recheck image capability before generation.";
}

function ProviderIcon({ large = false }: { large?: boolean }) {
  return (
    <span
      className={
        large ? "connection-provider-icon large" : "connection-provider-icon"
      }
    >
      <img src={codexLogo} alt="" />
    </span>
  );
}

const windows = navigator.userAgent.includes("Windows");
const terminal = windows ? "PowerShell" : "Terminal";

function CopyCommand({ command }: { command: string }) {
  const [message, setMessage] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setMessage("Copied");
    } catch {
      setMessage("Could not copy. Select the command to copy it manually.");
    }
  };
  return (
    <div>
      <div className="connection-command">
        <code>
          <span aria-hidden="true">{windows ? "PS> " : "$ "}</span>
          {command}
        </code>
        <Button
          size="compact"
          variant="secondary"
          onClick={() => {
            void copy();
          }}
        >
          <CopyIcon /> Copy
        </Button>
      </div>
      {message && <output className="connection-caption">{message}</output>}
    </div>
  );
}

function AccountSummary({ diagnosis }: { diagnosis: CodexDiagnosis }) {
  const email = diagnosis.runtime?.accountEmail;
  const [reveal, setReveal] = useState(false);
  const masked = reveal ? email : "••••••••••••••••";
  return (
    <dl
      className="connection-account-summary"
      data-email={typeof email === "string"}
    >
      <div className="connection-account-identity">
        <dt className="connection-account-label">
          <span>Account</span>
          {typeof email === "string" && (
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={reveal}
              onClick={() => {
                setReveal(!reveal);
              }}
            >
              <EyeIcon /> {reveal ? "Hide" : "Show"}
            </Button>
          )}
        </dt>
        <dd>
          <span className="connection-account-email">
            {typeof email === "string" ? masked : "—"}
          </span>
        </dd>
      </div>
      <div>
        <dt>Plan</dt>
        <dd>
          {typeof diagnosis.runtime?.accountPlan === "string"
            ? `ChatGPT ${formatPlan(diagnosis.runtime.accountPlan)}`
            : "—"}
        </dd>
      </div>
      <div>
        <dt>Signed in with</dt>
        <dd className="font-mono">ChatGPT</dd>
      </div>
      <div>
        <dt>Last image job in this session</dt>
        <dd className="connection-account-date font-mono">
          {diagnosis.imageToolObservedAt === undefined
            ? "No job observed"
            : formatDateTime(new Date(diagnosis.imageToolObservedAt * 1000))}
        </dd>
      </div>
    </dl>
  );
}

function terminalExecutable(diagnosis: CodexDiagnosis) {
  if (
    diagnosis.runtime?.selectedExecutable !== true ||
    diagnosis.executable === null
  ) {
    return "codex";
  }
  if (windows) {
    return `& '${diagnosis.executable.replaceAll("'", "''")}'`;
  }
  return `'${diagnosis.executable.replaceAll("'", "'\\''")}'`;
}

/** Paper 02.2: sign-in belongs to Codex; this app only rechecks. */
function SignInWithCodex({ diagnosis }: { diagnosis: CodexDiagnosis }) {
  const login = `${terminalExecutable(diagnosis)} login`;
  return (
    <div className="connection-hero-extra">
      <p className="connection-overline">
        Run the command in {terminal}, then recheck
      </p>
      <CopyCommand key={login} command={login} />
      <p className="connection-caption">
        Signing in over SSH or without a browser? Use{" "}
        <code className="font-mono">{login} --device-auth</code>.
      </p>
    </div>
  );
}

function SwitchAccountCommand({ diagnosis }: { diagnosis: CodexDiagnosis }) {
  const executable = terminalExecutable(diagnosis);
  const command = windows
    ? `${executable} logout; if ($?) { ${executable} login }`
    : `${executable} logout && ${executable} login`;
  return <CopyCommand key={command} command={command} />;
}

function RuntimePanel({
  state,
  choose,
}: {
  state: ConnectionState;
  choose: () => void;
}) {
  const d = displayedDiagnosis(state);
  return (
    <section
      className="connection-panel"
      aria-labelledby="connection-runtime-heading"
    >
      <header className="connection-panel-header">
        <h2 id="connection-runtime-heading">Runtime &amp; account</h2>
        <span>Read from Codex · changes apply on Recheck</span>
      </header>
      <div className="connection-runtime-row">
        <div>
          <h3>Codex executable</h3>
          <p>
            {d?.runtime?.selectedExecutable === true
              ? "Selected executable. Pick another if needed."
              : "Find an installed Codex executable."}
          </p>
        </div>
        <code title={d?.executable ?? undefined}>
          {d?.executable ?? "Not found or not checked"}
        </code>
        <Button
          size="compact"
          variant="secondary"
          disabled={state.enabled !== true || state.checking}
          focusableWhenDisabled={state.checking}
          onClick={choose}
          aria-label="Choose Codex executable"
        >
          Choose…
        </Button>
      </div>
      <div className="connection-runtime-row">
        <div>
          <h3>CODEX_HOME</h3>
          <p>Where Codex keeps its config and sign-in.</p>
        </div>
        <code>{d?.runtime?.codexHome ?? "—"}</code>
      </div>
      {d?.status === "chatgptSession" && (
        <div className="connection-runtime-row">
          <div>
            <h3>Switch ChatGPT account</h3>
            <p>Run in {terminal}, then return here and recheck.</p>
          </div>
          <SwitchAccountCommand diagnosis={d} />
        </div>
      )}
      <div className="connection-runtime-row">
        <div>
          <h3>Diagnostic ID</h3>
          <p>Use this ID to correlate local diagnostics.</p>
        </div>
        <code>{d?.diagnosticId ?? "Not checked"}</code>
      </div>
    </section>
  );
}

function SessionSummary({ diagnosis: d }: { diagnosis: CodexDiagnosis }) {
  const availability = generationAvailability(d);
  return availability === "unavailable" ? (
    <div className="connection-hero-extra">
      <p className="connection-overline">
        {d.imageGenerationCapability === false
          ? "General capability"
          : "Last observed turn"}
      </p>
      <div className="connection-report">
        <div className="connection-report-title">
          <strong>
            {d.imageGenerationCapability === false
              ? "Image generation not supported"
              : "Image tool not available"}
          </strong>
          {d.imageToolObservedAt !== undefined && (
            <time
              className="font-mono"
              dateTime={new Date(d.imageToolObservedAt * 1000).toISOString()}
            >
              {formatDateTime(new Date(d.imageToolObservedAt * 1000))}
            </time>
          )}
        </div>
        <p>Recheck after changing your plan or Codex settings.</p>
      </div>
    </div>
  ) : (
    <AccountSummary key={d.diagnosticId} diagnosis={d} />
  );
}
function RecoveryDetails({ state }: { state: ConnectionState }) {
  const d = displayedDiagnosis(state);
  const protocolError =
    d?.status === "incompatibleProtocol" ||
    d?.status === "initializeFailed" ||
    d?.status === "processExited";
  return (
    <>
      {state.enabled !== false && state.checking && d === undefined && (
        <div className="connection-hero-extra">
          <div className="connection-progress-label">
            <strong>Checking connection</strong>
            <span>Waiting for Codex</span>
          </div>
          <Progress
            value={null}
            className="connection-indeterminate"
            aria-label="Checking connection"
          />
        </div>
      )}
      {d?.status === "missingExecutable" && (
        <div className="connection-hero-extra">
          <p className="connection-overline">
            Not installed yet? Run in {terminal}, then recheck
          </p>
          <CopyCommand command="npm install -g @openai/codex" />
        </div>
      )}
      {protocolError && (
        <div className="connection-hero-extra">
          <p className="connection-overline">Diagnostic result</p>
          <div className="connection-report">
            <strong>App-server check unsuccessful</strong>
            <p>Use Recheck to validate the app-server contract again.</p>
          </div>
          {d.status === "incompatibleProtocol" && (
            <>
              <p className="connection-overline">
                Update Codex in {terminal}, then recheck
              </p>
              <CopyCommand command="npm install -g @openai/codex@latest" />
            </>
          )}
        </div>
      )}
      {d?.canSignIn === true && <SignInWithCodex diagnosis={d} />}
      {d?.status === "unsupportedAccount" && (
        <div className="connection-hero-extra">
          <p className="connection-overline">Switch to ChatGPT in Codex</p>
          <SwitchAccountCommand diagnosis={d} />
        </div>
      )}
      {d?.status === "chatgptSession" && <SessionSummary diagnosis={d} />}
    </>
  );
}

function ConnectionHero({
  state,
  usage,
  choose,
}: {
  state: ConnectionState;
  usage?: UsageLimit;
  choose: () => void;
}) {
  const status = connectionStatus(state, usage);
  const d = displayedDiagnosis(state);
  const needsExecutable =
    d?.status === "missingExecutable" || d?.status === "launchFailed";
  const variants = {
    info: "info",
    neutral: "default",
    success: "success",
    warning: "warning",
    blocked: "blocked",
    processing: "processing",
  } as const;
  const badgeVariant = variants[status.tone];
  return (
    <section
      className="connection-panel connection-hero"
      aria-label="Codex connection"
    >
      <div className="connection-hero-heading">
        <ProviderIcon large />
        <div className="connection-hero-text">
          <div className="connection-hero-title">
            <h2>Codex</h2>
            {typeof state.version === "string" && <span>{state.version}</span>}
            <Badge variant={badgeVariant} data-tone={status.tone}>
              <StatusGlyph tone={status.tone} />
              {status.label}
            </Badge>
          </div>
          <output>
            <span title={d?.diagnosticId}>{description(state)}</span>
          </output>
        </div>
        {needsExecutable && (
          <Button
            size="compact"
            onClick={choose}
            disabled={state.checking}
            focusableWhenDisabled
          >
            <FolderIcon /> Choose Codex executable…
          </Button>
        )}
      </div>
      <RecoveryDetails state={state} />
      {state.selection.isError && (
        <p role="alert">Could not open the file chooser. Try again.</p>
      )}
    </section>
  );
}

function ProviderSidebar({
  state,
  usage,
  project,
  backLabel,
  onBack,
}: {
  state: ConnectionState;
  usage?: UsageLimit;
  project?: Project | null;
  backLabel: string;
  onBack: () => void;
}) {
  const status = connectionStatus(state, usage);
  const { checking } = state;
  return (
    <aside className="connection-sidebar">
      <Button
        variant="ghost"
        size="compact"
        className="connection-back"
        onClick={onBack}
      >
        <ChevronLeftIcon /> Back to {backLabel}
      </Button>
      <div>
        <p className="connection-sidebar-label">Providers</p>
        <div className="connection-provider-row" data-tone={status.tone}>
          <ProviderIcon />
          <div className="connection-provider-label">
            <div className="connection-provider-name">
              <strong>Codex</strong>
              {typeof state.version === "string" && (
                <span>{state.version}</span>
              )}
            </div>
            <p>{status.label}</p>
          </div>
          <Switch
            aria-label="Enable Codex"
            checked={state.enabled === true}
            disabled={state.enabled === undefined || checking}
            onCheckedChange={(enabled) => {
              state.toggle.mutate({ enabled });
            }}
          />
        </div>
        {state.toggle.isError && (
          <p className="connection-caption" role="alert">
            Could not change Codex availability. Try again.
          </p>
        )}
      </div>
      <div className="connection-project-path">
        <FolderIcon size={15} />
        {project ? (
          <PathValue path={project.folder} />
        ) : (
          <span>No project open</span>
        )}
      </div>
    </aside>
  );
}

export function ConnectionDiagnostics({
  state,
  jobs,
  usage,
  usageError,
  project,
  backLabel,
  onBack,
}: {
  state: ConnectionState;
  jobs?: CoreQueryUtils["jobs"];
  usage?: UsageLimit;
  usageError?: unknown;
  project?: Project | null;
  backLabel: string;
  onBack: () => void;
}) {
  const d = state.checked;
  const { checking } = state;
  const main = useRef<HTMLDivElement>(null);
  const choose = () => {
    state.selection.mutate(undefined, {
      onSuccess: (selected) => {
        if (selected && main.current !== null) {
          main.current.scrollTop = 0;
        }
      },
    });
  };
  let checkedLabel =
    state.checkedAt === 0
      ? "Not checked"
      : `Checked ${formatClock(new Date(state.checkedAt))}`;
  if (state.enabled === false) {
    checkedLabel = "Not checked";
  } else if (state.checking) {
    checkedLabel = "Checking now";
  }
  return (
    <section
      aria-labelledby="ai-connection-heading"
      className="connection-workspace"
    >
      <ProviderSidebar
        state={state}
        usage={usage}
        project={project}
        backLabel={backLabel}
        onBack={onBack}
      />
      <div className="connection-main" ref={main}>
        <header className="connection-heading">
          <div>
            <h1 id="ai-connection-heading">AI Connection</h1>
            <p>
              Providers run on this device. Sign-in and plans stay with each
              provider&apos;s own app.
            </p>
          </div>
          <div className="connection-recheck">
            <span>{checkedLabel}</span>
            <Button
              size="compact"
              variant="secondary"
              disabled={state.enabled !== true || checking || !state.online}
              focusableWhenDisabled={state.checking}
              onClick={() => {
                void state.recheck();
              }}
            >
              {state.checking ? <Spinner /> : <RefreshCwIcon />}{" "}
              {state.checking ? "Checking…" : "Recheck"}
            </Button>
          </div>
        </header>
        <ConnectionHero state={state} usage={usage} choose={choose} />
        <div className="connection-detail-grid">
          <DiagnosticRows state={state} />
          <UsagePanel
            diagnosis={displayedDiagnosis(state)}
            checking={state.checking}
          />
        </div>
        {jobs && (
          <UsageLimitNotice
            jobs={jobs}
            projectId={project?.id}
            status={usage}
            canGenerate={allowsGeneration(d)}
            refreshConnection={state.refreshObservation}
          />
        )}
        {usageError !== undefined && usageError !== null && (
          <p role="alert">
            {jobErrorMessage(usageError, "Could not check submission status.")}
          </p>
        )}
        <RuntimePanel state={state} choose={choose} />
      </div>
    </section>
  );
}
