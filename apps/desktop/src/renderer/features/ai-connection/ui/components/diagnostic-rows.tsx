import type { CodexDiagnosis } from "@gameartcraft/contracts";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import {
  CheckIcon,
  CircleAlertIcon,
  InfoIcon,
  MinusIcon,
  XIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { diagnosisStatuses, formatPlan } from "../connection-status";
import type { ConnectionTone } from "../connection-status";
import type { ConnectionState } from "../use-connection";
import { PathValue } from "./path-value";

export function StatusGlyph({ tone }: { tone: ConnectionTone }) {
  const Icon = {
    success: CheckIcon,
    warning: CircleAlertIcon,
    blocked: XIcon,
    info: InfoIcon,
    neutral: MinusIcon,
    processing: Spinner,
  }[tone];
  return <Icon aria-hidden="true" className="connection-glyph" />;
}

interface Row {
  label: string;
  value: ReactNode;
  note?: string;
  tone: ConnectionTone;
  mono?: boolean;
}

function pendingRows(state: ConnectionState): Row[] {
  const checking = state.enabled !== false && state.checking;
  const waiting = checking ? "Checking…" : "Not checked";
  const pending: Row[] = [
    "Executable",
    "Version",
    "App-server",
    "ChatGPT account",
    "Image tool",
  ].map((label) => ({
    label,
    value: waiting,
    tone: checking ? "processing" : "neutral",
  }));
  if (state.login.pending) {
    const prior = state.previous;
    if (typeof prior?.executable === "string") {
      pending[0] = {
        label: "Executable",
        value: <PathValue path={prior.executable} />,
        note: "Found",
        tone: "success",
        mono: true,
      };
    }
    if (typeof prior?.version === "string") {
      pending[1] = {
        label: "Version",
        value: prior.version,
        tone: "success",
        mono: true,
      };
    }
    pending[2] = {
      label: "App-server",
      value: "Sign-in in progress",
      tone: "processing",
    };
    pending[3] = {
      label: "ChatGPT account",
      value: "Waiting for browser sign-in",
      tone: "processing",
    };
    pending[4] = {
      label: "Image tool",
      value: "Needs sign-in",
      tone: "neutral",
    };
  }
  return pending;
}

function imageRow(d: CodexDiagnosis): Row {
  const label = "Image tool";
  if (d.capabilityCheckFailed) {
    return {
      label,
      value: "Could not check general image capability",
      note: "Recheck",
      tone: "warning",
    };
  }
  if (d.status !== "chatgptSession") {
    return {
      label,
      value: "Not checked for a ChatGPT session.",
      tone: "neutral",
    };
  }
  if (d.imageGenerationCapability === false) {
    return { label, value: "Unsupported", tone: "blocked" };
  }
  if (d.imageGenerationCapability !== true) {
    return { label, value: "Unknown", tone: "warning" };
  }
  if (d.imageToolStatus === "unavailable") {
    return {
      label,
      value: "Not available in turn",
      note: "Supported",
      tone: "blocked",
    };
  }
  if (d.imageToolStatus === "verified") {
    return {
      label,
      value: "Verified in a turn",
      note: "Supported",
      tone: "success",
    };
  }
  return {
    label,
    value: "Reported · not yet observed",
    note: "First job",
    tone: "info",
  };
}

function versionRow(d: CodexDiagnosis, ready: boolean): Row {
  let tone: ConnectionTone = "neutral";
  if (ready && d.version !== null) {
    tone = "success";
  } else if (d.executable !== null) {
    tone = "warning";
  }
  return {
    label: "Version",
    value: d.version ?? "—",
    note: ready ? "Compatible" : "Not verified",
    tone,
    mono: true,
  };
}

function checkedRows(d: CodexDiagnosis): Row[] {
  const hasExecutable = d.executable !== null;
  const { account, appServerError } = diagnosisStatuses[d.status];
  const ready = appServerError === undefined;
  const accountTone: ConnectionTone =
    d.status === "chatgptSession" ? "success" : "warning";
  const prerequisite = hasExecutable ? "Needs app-server" : "Needs Codex";
  const processTone = hasExecutable ? "blocked" : "neutral";
  const location =
    d.runtime?.selectedExecutable === true ? "Selected" : "Discovered";
  return [
    {
      label: "Executable",
      value:
        d.executable === null ? "Not found" : <PathValue path={d.executable} />,
      note: hasExecutable ? location : undefined,
      tone: hasExecutable ? "success" : "blocked",
      mono: true,
    },
    versionRow(d, ready),
    {
      label: "App-server",
      value: appServerError ?? "Protocol verified",
      note: ready ? "Checked" : undefined,
      tone: ready ? "success" : processTone,
    },
    {
      label: "ChatGPT account",
      value: account ?? prerequisite,
      note:
        typeof d.runtime?.accountPlan === "string"
          ? formatPlan(d.runtime.accountPlan)
          : undefined,
      tone: ready ? accountTone : "neutral",
    },
    imageRow(d),
  ];
}

function diagnosticRows(state: ConnectionState): Row[] {
  const rows = state.checked ? checkedRows(state.checked) : pendingRows(state);
  return [
    ...rows,
    {
      label: "Network",
      value: state.online ? "Online (system)" : "Offline",
      tone: state.online ? "success" : "warning",
    },
  ];
}

export function DiagnosticRows({ state }: { state: ConnectionState }) {
  const rows = diagnosticRows(state);
  const passed = rows.filter((row) => row.tone === "success").length;
  const problems = rows.filter(
    (row) => row.tone === "blocked" || row.tone === "warning"
  ).length;
  const toVerify = rows.filter((row) => row.tone === "info").length;
  let summary = `${passed} of ${rows.length} checks passed`;
  if (problems > 0) {
    summary = `${problems} ${problems === 1 ? "problem" : "problems"}`;
  }
  if (state.checked?.canSignIn === true) {
    summary = "Sign-in needed";
  } else if (toVerify > 0) {
    summary = `${passed} passed · ${toVerify} to verify`;
  }
  if (state.enabled === false) {
    summary = "Disabled";
  } else if (state.checking || state.login.pending) {
    summary = state.login.pending ? "Waiting for sign-in" : "Checking…";
  }
  return (
    <section
      className="connection-panel"
      aria-labelledby="connection-details-heading"
    >
      <div className="connection-panel-header">
        <h2 id="connection-details-heading">Connection details</h2>
        <span>{summary}</span>
      </div>
      <dl className="connection-checks">
        {rows.map((row) => (
          <div
            key={row.label}
            className="connection-check-row"
            data-tone={row.tone}
          >
            <StatusGlyph tone={row.tone} />
            <dt>{row.label}</dt>
            <dd className={row.mono === true ? "font-mono" : ""}>
              {row.value}
            </dd>
            <dd className="connection-check-note">{row.note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
