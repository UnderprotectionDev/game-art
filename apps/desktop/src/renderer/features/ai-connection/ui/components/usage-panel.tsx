import type { CodexDiagnosis } from "@gameartcraft/contracts";
import { Meter } from "@gameartcraft/ui/components/meter";
import { formatDateTime } from "@gameartcraft/ui/lib/data-format";
import type { ReactNode } from "react";

import { formatPlan } from "../connection-status";

type Window = NonNullable<NonNullable<CodexDiagnosis["usage"]>["primary"]>;

/** Matches the Meter segment count so unknown and known wells line up. */
const UNKNOWN_SEGMENTS = 20;

function UsageWindow({
  value,
  fallback,
  checking,
  children,
}: {
  value?: Window | null;
  fallback: string;
  checking: boolean;
  /** A caption kept inside the window's padding. */
  children?: ReactNode;
}) {
  const duration = value?.windowDurationMins;
  let label = fallback;
  if (duration === 300) {
    label = "5-hour limit";
  } else if (duration === 10_080) {
    label = "Weekly limit";
  } else if (typeof duration === "number") {
    label =
      duration % 60 === 0
        ? `${duration / 60}-hour limit`
        : `${duration}-minute limit`;
  }
  const usageText = value ? `${value.usedPercent}% used` : "Unknown";
  return (
    <div className="connection-usage-window">
      <div className="connection-usage-label">
        <strong>{label}</strong>
        <span>{checking ? "Reading…" : usageText}</span>
      </div>
      {value ? (
        <>
          <Meter value={value.usedPercent} aria-label={label} />
          {value.resetsAt !== null && (
            <p>
              Resets{" "}
              <time dateTime={new Date(value.resetsAt * 1000).toISOString()}>
                {formatDateTime(new Date(value.resetsAt * 1000))}
              </time>
            </p>
          )}
        </>
      ) : (
        <div className="connection-meter-unknown" aria-hidden="true">
          {Array.from({ length: UNKNOWN_SEGMENTS }, (_, index) => (
            <span key={index} />
          ))}
        </div>
      )}
      {children}
    </div>
  );
}

const signInStatuses = new Set([
  "noSession",
  "apiKeySession",
  "unsupportedAccount",
  "sessionExpired",
]);

/** Paper 02.1/02.2: an unknown limit says where it comes from. */
function unknownUsageNote(diagnosis: CodexDiagnosis | undefined) {
  return diagnosis !== undefined && signInStatuses.has(diagnosis.status)
    ? "Usage appears after you sign in. Unknown is not 0%."
    : "Usage is read from Codex once it runs. Unknown is not 0%.";
}

export function UsagePanel({
  diagnosis,
  checking,
}: {
  diagnosis?: CodexDiagnosis;
  checking: boolean;
}) {
  const usage = diagnosis?.usage;
  const hasWindows = Boolean(usage?.primary ?? usage?.secondary);
  return (
    <section
      className="connection-panel"
      aria-labelledby="connection-usage-heading"
    >
      <header className="connection-panel-header">
        <h2 id="connection-usage-heading">Usage</h2>
        <span>
          From Codex
          {typeof diagnosis?.runtime?.accountPlan === "string"
            ? ` · ${formatPlan(diagnosis.runtime.accountPlan)}`
            : ""}
        </span>
      </header>
      {hasWindows ? (
        <>
          {usage?.primary && (
            <UsageWindow
              value={usage.primary}
              fallback="Primary limit"
              checking={checking}
            />
          )}
          {usage?.secondary && (
            <UsageWindow
              value={usage.secondary}
              fallback="Secondary limit"
              checking={checking}
            />
          )}
        </>
      ) : (
        // Paper 02 a2SQ: both known windows stay in place while unknown.
        <>
          <UsageWindow fallback="5-hour limit" checking={checking} />
          <UsageWindow fallback="Weekly limit" checking={checking}>
            <p className="connection-caption">{unknownUsageNote(diagnosis)}</p>
          </UsageWindow>
        </>
      )}
    </section>
  );
}
