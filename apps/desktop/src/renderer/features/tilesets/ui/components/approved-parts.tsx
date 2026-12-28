import { formatPath } from "@gameartcraft/ui/lib/data-format";

import type { ActionStatus, ApprovedFacts } from "../tileset-models";
import { InspectorFooter } from "./inspector-parts";

export type ApprovedAction = "thin" | "extra" | "send" | "edit";

/** Where an approved tileset is, in the project and in Godot. */
export function WhereItIs({
  facts,
  what,
}: {
  facts: ApprovedFacts;
  what: string;
}) {
  return (
    <dl className="tilesets-where">
      <div>
        <dt>In your project</dt>
        <dd title={facts.file}>
          {formatPath(facts.file, 40)} · {what}
        </dd>
      </div>
      <div>
        <dt>In Godot</dt>
        <dd>{facts.godotProject ?? "Not sent yet"}</dd>
      </div>
    </dl>
  );
}

export const approvedButton = (
  status: ActionStatus<ApprovedAction>,
  onAction: (action: ApprovedAction) => void,
  action: ApprovedAction,
  label: string
) => ({
  label,
  pending: status.pending === action,
  disabledReason:
    status.pending !== undefined && status.pending !== action
      ? "Wait for the current step to finish."
      : undefined,
  handleClick: () => {
    onAction(action);
  },
});

export function ApprovedFooter({
  facts,
  status,
  onAction,
}: {
  facts: ApprovedFacts;
  status: ActionStatus<ApprovedAction>;
  onAction: (action: ApprovedAction) => void;
}) {
  const send = approvedButton(status, onAction, "send", "Send to Godot");
  return (
    <InspectorFooter
      primary={{
        ...send,
        disabledReason: facts.sendUnavailable ?? send.disabledReason,
      }}
      secondary={approvedButton(status, onAction, "edit", "Open in Editor")}
      error={status.error}
      note={
        facts.sendUnavailable ??
        "You choose the Godot project before anything is written."
      }
    />
  );
}
