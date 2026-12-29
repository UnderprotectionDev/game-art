import type { Facing } from "@gameartcraft/contracts";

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

/** The views, then every action of the character. */
export function ClipCards({
  cards,
  selected,
  count,
}: {
  cards: readonly ClipCard[];
  selected: string;
  count: DirectionCount;
}) {
  return (
    <ul className="clips-cards" aria-label="Views and actions">
      {cards.map(({ id, title, detail, tiles, onPick }) => (
        <li key={id}>
          <button type="button" aria-pressed={id === selected} onClick={onPick}>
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
