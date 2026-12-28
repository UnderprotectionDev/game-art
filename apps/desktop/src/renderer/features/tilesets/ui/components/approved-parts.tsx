import { formatPath } from "@gameartcraft/ui/lib/data-format";
import type { ReactNode } from "react";

import type { ActionStatus, ApprovedFacts } from "../tileset-models";
import { InspectorFooter, stepButton } from "./inspector-parts";

export type ApprovedAction = "thin" | "extra" | "send" | "edit";

/** Where an approved tileset is, in the project and in Godot. */
export function WhereItIs({
  facts,
  what,
  godot,
}: {
  facts: ApprovedFacts;
  what: string;
  godot: ReactNode;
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
        <dd>{godot}</dd>
      </div>
    </dl>
  );
}

export function ApprovedFooter({
  facts,
  status,
  onAction,
}: {
  facts: ApprovedFacts;
  status: ActionStatus<ApprovedAction>;
  onAction: (action: ApprovedAction) => void;
}) {
  const send = stepButton(status, onAction, "send", "Send to Godot");
  return (
    <InspectorFooter
      primary={{
        ...send,
        disabledReason: facts.sendUnavailable ?? send.disabledReason,
      }}
      secondary={stepButton(status, onAction, "edit", "Open in Editor")}
      error={status.error}
      note={
        facts.sendUnavailable ??
        "You choose the Godot project before anything is written."
      }
    />
  );
}
