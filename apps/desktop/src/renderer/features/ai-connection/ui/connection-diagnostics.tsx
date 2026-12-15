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
  CheckIcon,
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
import { UsageLimitNotice } from "../../jobs/ui/usage-limit-notice";
import { DiagnosticRows, StatusGlyph } from "./components/diagnostic-rows";
import { PathValue } from "./components/path-value";
import { UsagePanel } from "./components/usage-panel";
import {
  connectionStatus,
  diagnosisStatuses,
  formatPlan,
} from "./connection-status";
import type { ConnectionState } from "./use-connection";

const codexLogo = new URL("../../../assets/codex.svg", import.meta.url).href;

function description(state: ConnectionState) {
  if (state.enabled === false) {
    return "Codex is disabled. New AI work is unavailable; local editing still works.";
  }
  if (state.login.start.isPending) {
    return "Starting Codex-managed browser sign-in…";
  }
  if (state.login.pending) {
    return "Waiting for you to finish sign-in in the browser. Nothing is signed in until Recheck confirms it.";
  }
  if (!state.online) {
    return "You're offline. Recheck when the network returns. Your project and local editing remain available.";
  }
  if (state.checking) {
    return "Checking the Codex installation, app-server, account and capability. Your project and local editing stay available.";
  }
  if (state.failed) {
    return "Core diagnostic unavailable. Recheck the connection.";
  }
  const d = state.checked;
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
    return "ChatGPT session detected. Image tool availability is not verified. It will be verified with your first generation.";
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
          <span aria-hidden="true">$ </span>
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
    <dl className="connection-account-summary">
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
        <dt>Last observed image tool</dt>
        <dd className="font-mono">
          {diagnosis.imageToolObservedAt === undefined
            ? "Not yet observed"
            : formatDateTime(new Date(diagnosis.imageToolObservedAt * 1000))}
        </dd>
      </div>
    </dl>
  );
}

function SignIn({ state }: { state: ConnectionState }) {
  const { login } = state;
  return (
    <div className="connection-hero-extra">
      <ol className="connection-sign-in-steps">
        <li data-active={!login.pending}>
          <span>{login.pending ? <CheckIcon size={13} /> : "1"}</span> Start
          Codex sign-in
        </li>
        <li data-active={login.pending}>
          <span>2</span> Finish sign-in in the browser Codex opens
        </li>
        <li>
          <span>3</span> Return here and recheck
        </li>
      </ol>
      <div className="connection-sign-in-action">
        <div>
          {login.pending ? (
            <>
              <Spinner aria-hidden="true" />
              <div>
                <strong>
                  {login.start.isPending
                    ? "Starting browser sign-in"
                    : "Watching for Codex sign-in to finish"}
                </strong>
                <p>
                  {login.start.isPending
                    ? "Waiting for Codex to open the browser."
                    : "Complete sign-in in your browser, or continue working locally."}
                </p>
              </div>
            </>
          ) : (
            <p>Continue in the browser that Codex opens.</p>
          )}
        </div>
        {login.pending ? (
          <Button
            variant="secondary"
            size="compact"
            disabled={login.start.isPending || login.cancel.isPending}
            onClick={() => {
              login.cancel.mutate();
            }}
            aria-label="Cancel sign-in"
          >
            Stop waiting
          </Button>
        ) : (
          <Button
            size="compact"
            disabled={
              state.checking || !state.online || login.status === undefined
            }
            onClick={() => {
              login.start.mutate();
            }}
          >
            Sign in with ChatGPT
          </Button>
        )}
      </div>
      {login.message !== undefined && !login.pending ? (
        <output className="connection-caption">{login.message}</output>
      ) : (
        <p className="connection-caption">
          {login.pending
            ? "Local editing remains available while you sign in."
            : "GameArtCraft never asks for, shows or stores an API key."}
        </p>
      )}
    </div>
  );
}

function RuntimePanel({
  state,
  choose,
}: {
  state: ConnectionState;
  choose: () => void;
}) {
  const d = state.checked;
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
          disabled={
            state.enabled !== true || state.checking || state.login.pending
          }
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
            <p>Run in Terminal, then return here and recheck.</p>
          </div>
          <CopyCommand command="codex logout && codex login" />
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
  const d = state.checked;
  const protocolError =
    d?.status === "incompatibleProtocol" ||
    d?.status === "initializeFailed" ||
    d?.status === "processExited";
  return (
    <>
      {state.enabled !== false && state.checking && !state.login.pending && (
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
            Not installed yet? Run in Terminal, then recheck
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
                Update Codex in Terminal, then recheck
              </p>
              <CopyCommand command="npm install -g @openai/codex@latest" />
            </>
          )}
        </div>
      )}
      {(state.login.pending || d?.canSignIn === true) && (
        <SignIn state={state} />
      )}
      {d?.status === "unsupportedAccount" && (
        <div className="connection-hero-extra">
          <p className="connection-overline">Switch to ChatGPT in Codex</p>
          <CopyCommand command="codex logout && codex login" />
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
  const d = state.checked;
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
            <span>{state.version ?? "—"}</span>
            <Badge variant={badgeVariant} data-tone={status.tone}>
              <StatusGlyph tone={status.tone} />
              {status.label}
            </Badge>
          </div>
          <output title={d?.diagnosticId}>{description(state)}</output>
        </div>
        {needsExecutable && (
          <Button size="compact" onClick={choose}>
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
  const checking = state.checking || state.login.pending;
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
              <span>{state.version ?? "—"}</span>
            </div>
            <p>{status.sidebarLabel ?? status.label}</p>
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
  usageError = false,
  project,
  backLabel,
  onBack,
}: {
  state: ConnectionState;
  jobs?: CoreQueryUtils["jobs"];
  usage?: UsageLimit;
  usageError?: boolean;
  project?: Project | null;
  backLabel: string;
  onBack: () => void;
}) {
  const d = state.checked;
  const checking = state.checking || state.login.pending;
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
              Providers run on this Mac. Sign-in and plans stay with each
              provider&apos;s own app.
            </p>
          </div>
          <div className="connection-recheck">
            <span>{checkedLabel}</span>
            <Button
              size="compact"
              variant="secondary"
              disabled={state.enabled !== true || checking || !state.online}
              onClick={() => {
                void state.recheck();
                void state.login.refreshStatus();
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
          <UsagePanel diagnosis={d} checking={state.checking} />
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
        {usageError && <p role="alert">Could not check submission status.</p>}
        <RuntimePanel state={state} choose={choose} />
      </div>
    </section>
  );
}
