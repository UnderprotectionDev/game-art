import type { ClipLoopNote, ClipTrack } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useSelector } from "@tanstack/react-store";
import type { ReactNode } from "react";

import { loopTransport } from "../../store/loop-clock-store";
import type { LoopClockStore } from "../../store/loop-clock-store";
import { loopQuestion, measuredLoop, noLoopText } from "../../store/loop-words";
import {
  ClipInspector,
  InspectorChoices,
  InspectorRows,
  InspectorSection,
} from "./clip-inspector";
import { LoopOutline, OutlineLegend } from "./loop-outline";
import type { LoopSide } from "./loop-stage";

const speeds = [
  { value: "1", speed: 1, label: "1×" },
  { value: "0.5", speed: 0.5, label: "½×" },
  { value: "0.25", speed: 0.25, label: "¼×" },
  { value: "step", speed: "step", label: "Step" },
] as const;

export function LoopSpeed({
  clock,
  tracks,
}: {
  clock: LoopClockStore;
  tracks: readonly ClipTrack[];
}) {
  const speed = useSelector(clock, (state) => state.speed);
  return (
    <InspectorChoices
      label="Play speed"
      value={speeds.find((option) => option.speed === speed)?.value}
      options={speeds}
      onPick={(value) => {
        const picked = speeds.find((option) => option.value === value);
        if (picked !== undefined) {
          loopTransport(clock, tracks).setSpeed(picked.speed);
        }
      }}
    />
  );
}

type NoteChoice = ClipLoopNote | "none";
const notes = [
  { value: "none", label: "Not set" },
  { value: "intended", label: "Intended" },
  { value: "stutter", label: "Stutter" },
] as const satisfies readonly { value: NoteChoice; label: string }[];

export function LoopNoteChoice({
  label,
  note,
  onNote,
}: {
  label: string;
  note: ClipLoopNote | null;
  onNote: (note: ClipLoopNote | null) => void;
}) {
  return (
    <InspectorChoices<NoteChoice>
      label={label}
      value={note ?? "none"}
      options={notes}
      onPick={(value) => {
        onNote(value === "none" ? null : value);
      }}
    />
  );
}

/** The loop point of one clip: outlines, numbers and the user's own note. */
export function LoopPointCard({
  side,
  badge,
  tracks,
  clock,
  promise,
  action,
  children,
}: {
  side: LoopSide;
  badge: string;
  tracks: readonly ClipTrack[];
  clock: LoopClockStore;
  /** What the check never does. */
  promise: string;
  /** A way out when there is no loop point. */
  action?: ReactNode;
  /** The note, with its own hint. */
  children: ReactNode;
}) {
  const loop = measuredLoop(side.track);
  const footer = (
    <Button
      variant="secondary"
      onClick={() => {
        loopTransport(clock, tracks).replay();
      }}
    >
      {loop === null ? "Replay" : "Replay loop point"}
    </Button>
  );
  const title = `Loop point · ${side.name}`;
  if (loop === null) {
    const none = noLoopText(side.track);
    return (
      <ClipInspector title={title} badge={badge} footer={footer}>
        <InspectorSection title="NO LOOP POINT">
          <div className="loop-question">
            <b>{none.title}</b>
            <p>{none.text}</p>
          </div>
          {action}
        </InspectorSection>
        <InspectorSection title="PLAY SPEED">
          <LoopSpeed {...{ clock, tracks }} />
        </InspectorSection>
      </ClipInspector>
    );
  }
  const marked = loop.jump || loop.hold;
  return (
    <ClipInspector title={title} badge={badge} footer={footer}>
      <InspectorSection title="LAST OVER FIRST">
        <div className="loop-compare-well">
          <LoopOutline side={side} size={192} />
        </div>
        <OutlineLegend track={side.track} />
        <LoopSpeed {...{ clock, tracks }} />
      </InspectorSection>
      <InspectorSection title="MEASURED">
        <InspectorRows
          rows={[
            {
              label: `F${loop.heldFrame} on screen`,
              value: `${loop.heldMs} ms`,
            },
            {
              label: `Body shift to F${loop.first}`,
              value: `${loop.shift} px`,
            },
          ]}
        />
        <div className="loop-question">
          <b>{loopQuestion(loop)}</b>
          <p>
            {marked
              ? `The check can’t tell which one you meant. ${promise}`
              : `The check sees no jump and no long frame. ${promise}`}
          </p>
        </div>
      </InspectorSection>
      <InspectorSection title="YOUR NOTE">{children}</InspectorSection>
    </ClipInspector>
  );
}
