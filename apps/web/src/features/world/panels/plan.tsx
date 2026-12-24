import { Check } from "lucide-react";
import { useState } from "react";

import { beats } from "../beats";
import type { BeatId } from "../beats";
import { mapTarget, reached } from "../choices";
import { Sprite } from "../sprite";
import { useShared } from "../state";

interface Need {
  /** Words of the notes that ask for this piece. */
  words: string;
  art: string;
  /** Stop where the piece is made. */
  stop: "turns" | "flight" | "familiar" | "jobs" | "effects" | "tiles" | "hud";
}

export const needs: Need[] = [
  { words: "an old wizard", art: "Wizard, 8 views", stop: "turns" },
  { words: "a stubborn owl", art: "Courier owl", stop: "familiar" },
  { words: "flies ahead", art: "Owl, flying clip", stop: "flight" },
  { words: "four kilns", art: "Dragonet", stop: "jobs" },
  { words: "a flooded road", art: "Marsh tiles", stop: "tiles" },
  { words: "spells", art: "Spell buttons", stop: "hud" },
  { words: "summon storms and spirits", art: "Spell effects", stop: "effects" },
];

export const orderOf = (stop: BeatId) =>
  beats.findIndex(({ id }) => id === stop);

/** Pieces of the list whose stop the visitor has left behind. */
function useProgress() {
  const furthest = useShared(reached, (state) => state);
  const done = needs.filter(({ stop }) => orderOf(stop) < furthest).length;
  return { done, total: needs.length, furthest };
}

function Illustration({ stop }: { stop: Need["stop"] }) {
  switch (stop) {
    case "turns": {
      return <Sprite sheet="hero" row={0} cell={80} scale={1} />;
    }
    case "flight": {
      return <Sprite sheet="owls" row={1} cell={64} scale={1} />;
    }
    case "familiar": {
      return <Sprite sheet="owls" row={0} cell={64} scale={1} />;
    }
    case "jobs": {
      return <Sprite sheet="familiars" row={5} cell={64} scale={1} />;
    }
    case "effects": {
      return <Sprite sheet="vfx" row={3} column={5} cell={144} scale={1} />;
    }
    case "tiles": {
      return <i className="island" />;
    }
    case "hud": {
      return (
        <img
          alt=""
          width={36}
          height={36}
          src="/art/world/hud/icon-briar.webp"
        />
      );
    }
    default: {
      return null;
    }
  }
}

/** The words and their destinations share the same highlight. */
export function Plan() {
  const { done, total, furthest } = useProgress();
  const [open, setOpen] = useState<string | null>(null);
  const word = (index: number) => {
    const need = needs[index];
    return need === undefined ? null : (
      <button
        type="button"
        aria-haspopup="dialog"
        data-open={open === need.stop}
        onPointerEnter={() => {
          setOpen(need.stop);
        }}
        onPointerLeave={() => {
          setOpen(null);
        }}
        onFocus={() => {
          setOpen(need.stop);
        }}
        onBlur={() => {
          setOpen(null);
        }}
        onClick={() => {
          mapTarget.setState(() => need.stop);
        }}
      >
        {need.words}
      </button>
    );
  };
  return (
    <div className="surface plan">
      <header>
        <h3>Adventure journal</h3>
        <output>
          {done} / {total} visited
        </output>
      </header>
      <p className="notes">
        You are {word(0)} on the road to the academy, with {word(1)} that{" "}
        {word(2)} of you. In the hills {word(3)} hatch your first dragon. Past{" "}
        {word(4)} you learn {word(5)} that {word(6)}.
      </p>
      <ul className="needs" data-arrive="roll">
        {needs.map(({ art, stop }) => {
          const isDone = orderOf(stop) < furthest;
          return (
            <li key={stop}>
              <a
                data-open={open === stop}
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
                <span className="journal-icon">
                  <Illustration stop={stop} />
                </span>
                {art}
                {isDone ? <Check aria-label="Visited" size={15} /> : null}
              </a>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              mapTarget.setState(() => true);
            }}
          >
            <span className="journal-icon">
              <img
                alt=""
                src="/art/world/items/map-piece.webp"
                width={44}
                height={44}
              />
            </span>
            World map
          </button>
        </li>
      </ul>
    </div>
  );
}
