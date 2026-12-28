import type { ActionStatus, UnreadCandidate } from "../tileset-models";
import { ReviewHeader, TilesetsButton } from "./controls";
import { Inspector, InspectorFooter } from "./inspector-parts";

const waitForStep = "Wait for the current step to finish.";

function unreadText(candidate: UnreadCandidate) {
  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- The default is still being read.
  switch (candidate.state) {
    case "unreadable": {
      return {
        title: "Can't be cut into tiles",
        text: "The picture from the AI doesn't follow the tile layout. A new request can draw it again.",
      };
    }
    case "unavailable": {
      return { title: "Can't be shown", text: candidate.reason };
    }
    default: {
      return {
        title: "Checking the tiles",
        text: "This Mac cuts and checks them now.",
      };
    }
  }
}

/** Stands in the stage while a candidate has no picture. */
export function UnreadStage({
  candidate,
  kind,
}: {
  candidate: UnreadCandidate;
  kind: "platform" | "texture";
}) {
  const { title, text } = unreadText(candidate);
  return (
    <div className="tilesets-stage" data-kind={kind}>
      <div
        className="tilesets-unread"
        role={candidate.state === "checking" ? "status" : "alert"}
      >
        <strong>{title}</strong>
        <p>{text}</p>
      </div>
    </div>
  );
}

/** An approved tileset before its picture is there. */
export function UnreadApproved({
  name,
  reason,
  onRetry,
}: {
  name: string;
  /** Why it can't be read; unset while it is being read. */
  reason?: string;
  onRetry: () => void;
}) {
  return (
    <section className="tilesets-review" aria-label={name}>
      <ReviewHeader trail={`Tilesets › ${name}`} title={name} />
      <div className="tilesets-stage">
        <div
          className="tilesets-unread"
          role={reason === undefined ? "status" : "alert"}
        >
          {reason === undefined ? (
            <p>Reading the approved picture…</p>
          ) : (
            <>
              <strong>Can&apos;t be shown</strong>
              <p>{reason}</p>
              <TilesetsButton size="small" onClick={onRetry}>
                Try again
              </TilesetsButton>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export function UnreadInspector({
  candidate,
  kind,
  status,
  onRemake,
}: {
  candidate: UnreadCandidate;
  kind: "Platform" | "Texture";
  status: ActionStatus<string>;
  onRemake?: () => void;
}) {
  const { state } = candidate;
  return (
    <Inspector title={`${candidate.slot} · ${candidate.label}`} note={kind}>
      <div className="tilesets-inspector-body">
        <section className="tilesets-inspector-section">
          <p>
            {state === "checking"
              ? "The checks appear here in a moment."
              : unreadText(candidate).text}
          </p>
        </section>
      </div>
      {state !== "checking" && (
        <InspectorFooter
          primary={
            state === "unreadable"
              ? onRemake && {
                  label: "Make this candidate again",
                  pending: status.pending === "remake",
                  disabledReason:
                    status.pending === undefined || status.pending === "remake"
                      ? status.aiUnavailable
                      : waitForStep,
                  handleClick: onRemake,
                }
              : { label: "Try again", handleClick: candidate.onRetry }
          }
          error={status.error}
          note={
            state === "unreadable"
              ? (status.aiUnavailable ?? "Sends 1 request.")
              : undefined
          }
        />
      )}
    </Inspector>
  );
}
