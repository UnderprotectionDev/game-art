import { formatPath } from "@gameartcraft/ui/lib/data-format";
import type { ReactNode } from "react";

import type { ActionStatus, ApprovedFacts } from "../tileset-models";
import { TilesetsButton } from "./controls";
import {
  InspectorFooter,
  InspectorSection,
  stepButton,
} from "./inspector-parts";

export type ApprovedAction = "thin" | "extra" | "send" | "join" | "edit";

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

/** The candidates of the same request that were not approved. */
export function OtherCandidates({
  candidates,
  onOpen,
}: {
  candidates: readonly { id: string; slot: string; label: string }[];
  onOpen: (id: string) => void;
}) {
  return (
    candidates.length > 0 && (
      <InspectorSection title="Other candidates" className="tilesets-additions">
        <p>Still here. Approving one saves it next to this one.</p>
        <ul>
          {candidates.map(({ id, slot, label }) => (
            <li key={id}>
              <div>
                <strong>{slot}</strong>
                <span>{label}</span>
              </div>
              <TilesetsButton
                size="small"
                onClick={() => {
                  onOpen(id);
                }}
              >
                Review <span className="sr-only">{slot}</span>
              </TilesetsButton>
            </li>
          ))}
        </ul>
      </InspectorSection>
    )
  );
}

/** A texture that repeats on every side mostly goes on into a terrain. It can
 * also reach Godot by itself. */
const nextSteps = {
  send: {
    label: "Deliver to Godot…",
    note: "You see every file before anything is written.",
  },
  join: {
    label: "Build a terrain…",
    note: "A terrain joins it with a second texture. By itself, Godot gets one picture that repeats.",
  },
} as const;

export function ApprovedFooter({
  next,
  status,
  onAction,
}: {
  next: keyof typeof nextSteps;
  status: ActionStatus<ApprovedAction>;
  onAction: (action: ApprovedAction) => void;
}) {
  const { label, note } = nextSteps[next];
  return (
    <InspectorFooter
      goesOn
      primary={stepButton(status, onAction, next, label)}
      secondary={[
        ...(next === "join"
          ? [stepButton(status, onAction, "send", nextSteps.send.label)]
          : []),
        stepButton(status, onAction, "edit", "Open in Editor"),
      ]}
      error={status.error}
      note={note}
    />
  );
}
