import { Check } from "lucide-react";
import { useState } from "react";

import { beats } from "../beats";
import type { BeatId } from "../beats";
import { reached } from "../choices";
import { useShared } from "../state";

interface Need {
  /** Words of the notes that ask for this piece. */
  words: string;
  art: string;
  /** Stop where the piece is made. */
  stop: BeatId;
}

export const needs: Need[] = [
  { words: "an old wizard", art: "Wizard, 8 views", stop: "turns" },
  { words: "a stubborn owl", art: "Courier owl", stop: "familiar" },
  { words: "flies ahead", art: "Owl, flying clip", stop: "flight" },
  { words: "four kilns", art: "Dragonet", stop: "jobs" },
  { words: "a flooded road", art: "Marsh tiles", stop: "tiles" },
  { words: "spells", art: "Spell buttons", stop: "hud" },
  { words: "freeze and burn", art: "Two effects", stop: "effects" },
];

export const orderOf = (stop: BeatId) =>
  beats.findIndex(({ id }) => id === stop);

/** Pieces of the list whose stop the visitor has left behind. */
function useProgress() {
  const furthest = useShared(reached, (state) => state);
  const done = needs.filter(({ stop }) => orderOf(stop) < furthest).length;
  return { done, total: needs.length, furthest };
}

/** The design document, and the list of art that comes out of it. */
export function Plan() {
  const { done, total, furthest } = useProgress();
  const [open, setOpen] = useState<string | null>(null);
  const word = (index: number) => {
    const need = needs[index];
    return need === undefined ? null : (
      <mark data-open={open === need.stop}>{need.words}</mark>
    );
  };
  return (
    <div className="surface plan">
      <header>
        <h3>Design document</h3>
        <span className="data">Version 3</span>
      </header>
      <p className="well notes">
        You are {word(0)} on the road to the academy, with {word(1)} that{" "}
        {word(2)} of you. In the hills {word(3)} hatch your first dragon. Past{" "}
        {word(4)} you learn {word(5)} that {word(6)}.
      </p>
      <header>
        <h3>Asset list</h3>
        <output className="data">
          {done} of {total} approved
        </output>
      </header>
      <ul className="needs" data-arrive="roll">
        {needs.map(({ art, stop }) => {
          const isDone = orderOf(stop) < furthest;
          return (
            <li key={stop}>
              <a
                data-done={isDone}
                href={`#${stop}`}
                onBlur={() => {
                  setOpen(null);
                }}
                onFocus={() => {
                  setOpen(stop);
                }}
                onPointerEnter={() => {
                  setOpen(stop);
                }}
                onPointerLeave={() => {
                  setOpen(null);
                }}
              >
                <i aria-hidden="true">
                  {isDone ? <Check size={13} strokeWidth={3.5} /> : null}
                </i>
                {art}
                <span>{isDone ? "Approved" : "Open"}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
