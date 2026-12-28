import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import type { ReactNode } from "react";

import type { OpenSlot } from "../tileset-models";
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
  drawing: { text: "Drawing", tone: "info" },
  waiting: { text: "Waiting", tone: "muted" },
  failed: { text: "Failed", tone: "danger" },
  stopped: { text: "Stopped", tone: "muted" },
} as const;

export const openSlotStatus = ({ state }: OpenSlot) => openStatus[state];

export const openCard = (slot: OpenSlot): CandidateCard => ({
  slot: slot.slot,
  status: openSlotStatus(slot),
});

export function CandidateStrip({
  kind,
  cards,
  hint,
  selectedId,
  onSelect,
}: {
  kind: "platform" | "texture";
  cards: readonly CandidateCard[];
  hint: string;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <section className="tilesets-candidates" aria-label="Candidates">
      <header>
        <h3>Candidates</h3>
        <p>{hint}</p>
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
