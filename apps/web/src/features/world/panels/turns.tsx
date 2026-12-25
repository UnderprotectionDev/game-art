import { Button } from "@gameartcraft/ui/components/button";
import { Check, RotateCcw, X } from "lucide-react";
import type { KeyboardEvent } from "react";

import { change, pick, play, useLook } from "../choices";
import { court, SIDES, touchCourt, turnTo, VIEWS, WRONG } from "../court-state";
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
const STEPS: Partial<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };

/** The arrow keys turn him like the table under his feet. */
function turnByKey(event: KeyboardEvent<HTMLUListElement>) {
  const step = STEPS[event.key];
  const cell =
    event.target instanceof Element
      ? event.target.closest<HTMLElement>("[data-view]")
      : null;
  if (step === undefined || !cell) {
    return;
  }
  event.preventDefault();
  const next = (Number(cell.dataset.view) + step + SIDES) % SIDES;
  turnTo(next);
  event.currentTarget
    .querySelector<HTMLElement>(`[data-view="${next}"]`)
    ?.focus();
}

function Mark({ state }: { state: string }) {
  if (state === "drawing") {
    return null;
  }
  return state === "wrong" ? (
    <X aria-hidden="true" size={14} strokeWidth={3.5} />
  ) : (
    <Check aria-hidden="true" size={14} strokeWidth={3.5} />
  );
}

/** The views of one character, each approved on its own. */
export function Turns() {
  const isTurned = useLook("turned");
  const facing = useShared(play, (state) => state.facing);
  const awake = useShared(court, (state) => state.view);
  const isDrawing = useShared(court, (state) => state.isDrawing);
  // The card changes when the twister on the map lets go of the figure.
  const isFixed = isTurned !== isDrawing;
  const verdict = isFixed
    ? "The staff is back in his right hand"
    : "NW: the staff is in the wrong hand";
  const stateOf = (view: number) => {
    if (view !== WRONG) {
      return "approved";
    }
    if (isDrawing) {
      return "drawing";
    }
    return isFixed ? "approved" : "wrong";
  };
  return (
    <div className="surface turns">
      <header>
        <h3>Wizard</h3>
        <output className="data">{isFixed ? 8 : 7} of 8 approved</output>
      </header>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- The buttons inside take the keys. */}
      <ul className="compass" onKeyDown={turnByKey}>
        {CELLS.map((view) => {
          if (view === null) {
            return (
              <li className="card" key="card">
                <i aria-hidden="true" data-hand={VIEWS[awake]} />
                <img
                  alt=""
                  height={96}
                  src="/art/world/portrait.webp"
                  width={96}
                />
              </li>
            );
          }
          const state = stateOf(view);
          const isMirrored = view === WRONG && !isFixed;
          return (
            <li key={view}>
              <button
                aria-label={`${VIEWS[view]}, face ${names[view]}`}
                aria-pressed={facing === view}
                data-awake={awake === view}
                data-state={state}
                data-view={view}
                onClick={() => {
                  if (facing === view) {
                    change({ facing: null });
                  } else {
                    turnTo(view);
                  }
                }}
                type="button"
              >
                <code>{VIEWS[view]}</code>
                <Sprite
                  cell={80}
                  className={isMirrored ? "mirrored" : ""}
                  column={isMirrored ? 3 : view}
                  row={5}
                  scale={1}
                  sheet="hero"
                />
                <Mark state={state} />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="turns-row">
        <p aria-live="polite">
          {isDrawing ? "The other seven stay as they are" : verdict}
        </p>
        <Button
          onClick={() => {
            touchCourt();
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
