import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import type { ReactNode } from "react";

import type {
  OpenSlot,
  ProgressSlot,
  UnreadCandidate,
} from "../tileset-models";
import { TilesetsButton } from "./controls";
import type { Tone } from "./controls";

export interface CandidateCard {
  slot: string;
  /** Unset for a slot that has nothing to show. */
  id?: string;
  label?: string;
  status: { text: string; tone: Tone | "info" | "muted" };
  picture?: ReactNode;
}

const openStatus = {
  ready: { text: "Ready to review", tone: "review" },
  drawing: { text: "Drawing", tone: "info" },
  waiting: { text: "Waiting", tone: "muted" },
  failed: { text: "Failed", tone: "danger" },
  stopped: { text: "Stopped", tone: "muted" },
  setAside: { text: "Set aside", tone: "muted" },
  checking: { text: "Checking", tone: "muted" },
  unreadable: { text: "Can't be cut into tiles", tone: "danger" },
  unavailable: { text: "Can't be shown", tone: "danger" },
} as const;

export const openSlotStatus = ({ state }: ProgressSlot) => openStatus[state];

/** A card without a picture. An unread candidate can still be opened. */
export const openCard = (slot: OpenSlot | UnreadCandidate): CandidateCard => ({
  slot: slot.slot,
  ...("id" in slot && { id: slot.id, label: slot.label }),
  status: openSlotStatus(slot),
});

export function CandidateStrip({
  kind,
  cards,
  hint,
  selectedId,
  onSelect,
  onProgress,
}: {
  kind: "platform" | "texture";
  cards: readonly CandidateCard[];
  hint: string;
  selectedId: string;
  onSelect: (id: string) => void;
  /** Back to the requests, for the slots that have no candidate. */
  onProgress?: () => void;
}) {
  const unmade = cards.some(({ id }) => id === undefined);
  return (
    <section className="tilesets-candidates" aria-label="Candidates">
      <header>
        <h3>Candidates</h3>
        <p>{hint}</p>
        {unmade && onProgress && (
          <TilesetsButton size="small" onClick={onProgress}>
            Show requests
          </TilesetsButton>
        )}
      </header>
      <ToggleGroup
        aria-label="Candidate"
        className="tilesets-candidate-cards"
        data-kind={kind}
        value={[selectedId]}
        onValueChange={(next: unknown[]) => {
          const picked = cards.find(
            ({ id }) => id !== undefined && id === next[0]
          );
          if (picked?.id !== undefined) {
            onSelect(picked.id);
          }
        }}
      >
        {cards.map(({ slot, id, label, status, picture }) => (
          <ToggleGroupItem
            key={slot}
            value={id ?? slot}
            aria-disabled={id === undefined ? true : undefined}
          >
            {picture ?? (
              <span className="tilesets-candidate-empty" aria-hidden="true" />
            )}
            <span>
              <span>
                <b>{slot}</b> {label}
              </span>{" "}
              <span data-tone={status.tone}>{status.text}</span>
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </section>
  );
}
