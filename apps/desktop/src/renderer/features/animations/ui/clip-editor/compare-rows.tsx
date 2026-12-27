import type { ClipTrack } from "@gameartcraft/contracts";
import {
  RadioGroup,
  RadioGroupItem,
} from "@gameartcraft/ui/components/radio-group";
import { Toggle } from "@gameartcraft/ui/components/toggle";

import { choose, toggleMark } from "../../store/compare-store";
import type { CompareStore } from "../../store/compare-store";
import type { LoopClockStore } from "../../store/loop-clock-store";
import { measuredLoop } from "../../store/loop-words";
import type { Candidate } from "./compare-candidates";
import { LoopOutline } from "./loop-outline";
import { LoopRow, LoopTransport } from "./loop-rows";

function ChooseRadio({
  candidate: { id, name, open },
  chosen,
}: {
  candidate: Candidate;
  chosen: boolean;
}) {
  return (
    <label className="compare-choose" data-chosen={chosen || undefined}>
      <RadioGroupItem value={id} disabled={open === undefined} />
      <span>
        {chosen ? "Chosen" : "Choose"}
        <span className="sr-only"> {name}</span>
      </span>
    </label>
  );
}

/** Says which two loop points a press puts side by side. */
function outlineHint(name: string, pressed: boolean, partner?: string) {
  if (pressed) {
    return "Back to all candidates";
  }
  return partner === undefined
    ? `Compare the loop point of ${name}`
    : `Compare the loop points of ${partner} and ${name}`;
}

/** The outlines of one loop point; a press puts two of them side by side. */
function OutlineToggle({
  candidate: { id, name, open },
  store,
  pressed,
  partner,
}: {
  candidate: Candidate;
  store: CompareStore;
  pressed: boolean;
  /** The clip it would stand beside. */
  partner?: string;
}) {
  if (open === undefined || measuredLoop(open.side.track) === null) {
    return <span className="loop-thumb" />;
  }
  return (
    <Toggle
      className="loop-thumb"
      aria-label={`Compare loop point, ${name}`}
      pressed={pressed}
      title={outlineHint(name, pressed, partner === name ? undefined : partner)}
      onPressedChange={() => {
        store.setState((state) => toggleMark(state, id));
      }}
    >
      <LoopOutline side={open.side} size={90} />
    </Toggle>
  );
}

function wherePlayed(count: number) {
  if (count === 3) {
    return "in all three";
  }
  return count === 2 ? "in both" : "";
}

/** Every candidate's frames, measurement and the user's choice. */
export function CompareRows({
  candidates,
  chosen,
  comparing,
  partner,
  tracks,
  store,
  clock,
}: {
  candidates: readonly Candidate[];
  chosen: string | null;
  /** The clips picked for the loop point comparison. */
  comparing: readonly string[];
  partner?: string;
  tracks: readonly ClipTrack[];
  store: CompareStore;
  clock: LoopClockStore;
}) {
  return (
    <RadioGroup
      aria-label="Your choice"
      className="loop-panel compare-panel"
      value={chosen}
      onValueChange={(id: unknown) => {
        if (typeof id === "string") {
          store.setState((state) => choose(state, id));
        }
      }}
    >
      <LoopTransport
        {...{ clock, tracks }}
        where={wherePlayed(tracks.length)}
      />
      {candidates.map((candidate) => {
        const { id, name, open, problem } = candidate;
        const radio = (
          <ChooseRadio candidate={candidate} chosen={id === chosen} />
        );
        return open === undefined ? (
          <fieldset key={id} className="loop-row" aria-label={name}>
            <p className="loop-row-name">
              <b>{name}</b>
            </p>
            <p className="compare-row-empty">
              {problem === undefined
                ? "Opening…"
                : "Not opened, so there is nothing to measure."}
            </p>
            {radio}
          </fieldset>
        ) : (
          <LoopRow
            key={id}
            side={open.side}
            label={name}
            {...{ tracks, clock }}
            outline={
              <OutlineToggle
                {...{ candidate, store, partner }}
                pressed={comparing.includes(id)}
              />
            }
          >
            {radio}
          </LoopRow>
        );
      })}
    </RadioGroup>
  );
}
