import { Button } from "@gameartcraft/ui/components/button";
import { Check, RotateCcw } from "lucide-react";

import { change, pick, play, useLook } from "../choices";
import { REJECTED, VIEWS } from "../scene";
import { Sprite } from "../sprite";
import { useShared } from "../state";

/** The compass read row by row; the middle holds the character card. */
const CELLS = [5, 4, 3, 6, null, 2, 7, 0, 1];
const names = [
  "south",
  "south-east",
  "east",
  "north-east",
  "north",
  "north-west",
  "west",
  "south-west",
];

/** The views of one character, each approved on its own. */
export function Turns() {
  const isTurned = useLook("turned");
  const facing = useShared(play, (state) => state.facing);
  return (
    <div className="surface turns">
      <header>
        <h3>Wizard</h3>
        <output className="data">{isTurned ? 8 : 7} of 8 approved</output>
      </header>
      <ul className="compass">
        {CELLS.map((view) => {
          if (view === null) {
            return (
              <li className="card" key="card">
                <img
                  alt=""
                  height={96}
                  src="/art/world/portrait.webp"
                  width={96}
                />
              </li>
            );
          }
          const isWrong = view === REJECTED && !isTurned;
          return (
            <li key={view}>
              <button
                aria-label={`${VIEWS[view]}, face ${names[view]}`}
                aria-pressed={facing === view}
                data-wrong={isWrong}
                onClick={() => {
                  change({ facing: facing === view ? null : view });
                }}
                type="button"
              >
                <code>{VIEWS[view]}</code>
                <Sprite
                  cell={80}
                  className={isWrong ? "mirrored" : ""}
                  column={isWrong ? 3 : view}
                  row={5}
                  scale={1}
                  sheet="hero"
                />
                {isWrong ? null : (
                  <Check aria-hidden="true" size={14} strokeWidth={3.5} />
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="turns-row">
        <p aria-live="polite">
          {isTurned
            ? "The staff is back in his right hand"
            : "NW: the staff is in the wrong hand"}
        </p>
        <Button
          onClick={() => {
            pick({ turned: !isTurned });
          }}
          variant="secondary"
        >
          <RotateCcw />
          {isTurned ? "Reject NW again" : "Redraw only NW"}
        </Button>
      </div>
    </div>
  );
}
