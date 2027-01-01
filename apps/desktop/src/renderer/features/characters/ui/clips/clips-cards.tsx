import type { Facing } from "@gameartcraft/contracts";
import { useCallback } from "react";
import type { RefObject } from "react";

import type { ViewTile } from "../views/view-tiles";
import { compassRows, facingsOf } from "../views/view-words";
import type { DirectionCount } from "../views/view-words";

/** The compass in small: one square for each direction, by its state. */
function MiniCompass({
  tiles,
  count,
}: {
  /** Left out for clips that belong to no direction. */
  tiles?: ReadonlyMap<Facing, Pick<ViewTile, "state">>;
  count: DirectionCount;
}) {
  const facings = facingsOf(count);
  return (
    <span className="clips-compass" aria-hidden="true">
      {compassRows
        .flat()
        .map((facing) =>
          facing === null ? (
            <i
              key="middle"
              data-state={tiles === undefined ? "approved" : "none"}
            />
          ) : (
            <i
              key={facing}
              data-state={
                facings.includes(facing)
                  ? (tiles?.get(facing)?.state ?? "missing")
                  : "none"
              }
            />
          )
        )}
    </span>
  );
}

export interface ClipCard {
  id: string;
  title: string;
  detail: string;
  tiles?: ReadonlyMap<Facing, Pick<ViewTile, "state">>;
  onPick: () => void;
}

// Keep the selected action in the horizontal strip when the window narrows.
function revealAction(button: HTMLButtonElement | null) {
  const strip = button?.closest("ul");
  let observer: ResizeObserver | undefined;
  if (button && strip && typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(() => {
      const bounds = strip.getBoundingClientRect();
      const card = button.getBoundingClientRect();
      if (card.left < bounds.left || card.right > bounds.right) {
        strip.scrollLeft +=
          card.left < bounds.left
            ? card.left - bounds.left
            : card.right - bounds.right;
      }
    });
    observer.observe(strip);
  }
  return () => {
    observer?.disconnect();
  };
}

/** The views, then every action of the character. */
export function ClipCards({
  cards,
  selected,
  count,
  pressedRef,
}: {
  cards: readonly ClipCard[];
  selected: string;
  /** Set by a press. Every action has its own page, so the press takes the
   * pressed card away and the next page's card gets the focus back. */
  pressedRef: RefObject<boolean>;
  count: DirectionCount;
}) {
  const attach = useCallback(
    (button: HTMLButtonElement | null) => {
      if (button && pressedRef.current) {
        pressedRef.current = false;
        button.focus({ preventScroll: true });
      }
      return revealAction(button);
    },
    [pressedRef]
  );
  return (
    <ul className="clips-cards" aria-label="Views and actions">
      {cards.map(({ id, title, detail, tiles, onPick }) => (
        <li key={id}>
          <button
            ref={id === selected ? attach : undefined}
            type="button"
            aria-pressed={id === selected}
            onClick={() => {
              pressedRef.current = id !== selected;
              onPick();
            }}
          >
            <MiniCompass tiles={tiles} count={count} />
            <span>
              <strong title={title}>{title}</strong> <span>{detail}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
