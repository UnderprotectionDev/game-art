import type { Facing } from "@gameartcraft/contracts";
import { CheckIcon } from "lucide-react";
import { useRef } from "react";

import { shortId } from "../../../editor/ui/workspace/editor-env";
import type { ViewTile } from "./view-tiles";
import { compassRows, facingsOf, facingWords } from "./view-words";
import type { DirectionCount } from "./view-words";
import { countWord } from "./views-action";
import type { ViewsPlace } from "./views-data";
import { facingAfterKey } from "./views-keys";
import { tilePicture, ViewPicture } from "./views-picture";
import { stateWords, ViewStatus } from "./views-status";

/** The name of what a tile shows: an Asset, a Candidate or a Job. */
export function tileId(tile: ViewTile) {
  switch (tile.state) {
    case "approved": {
      return `${shortId("A", tile.revision.assetId)}/R${tile.revisionNumber}`;
    }
    case "inReview":
    case "rejected": {
      return shortId("C", tile.resultId);
    }
    case "making":
    case "failed": {
      return shortId("J", tile.jobId);
    }
    case "missing": {
      return "";
    }
    default: {
      return tile satisfies never;
    }
  }
}

const emptyWords: Partial<Record<ViewTile["state"], string>> = {
  missing: "Not made yet",
  making: "Codex is drawing this view",
  failed: "No picture arrived",
};

/** The directions around the count, each in its place on the compass. */
export function ViewsGrid({
  place,
  tiles,
  count,
  selected,
  pixels,
  onSelect,
}: {
  place: ViewsPlace;
  tiles: ReadonlyMap<Facing, ViewTile>;
  count: DirectionCount;
  selected: Facing;
  pixels: number;
  onSelect: (facing: Facing) => void;
}) {
  const buttons = useRef(new Map<Facing, HTMLButtonElement>());
  const facings = facingsOf(count);
  const shown = facings.flatMap((facing) => tiles.get(facing) ?? []);
  const having = (state: ViewTile["state"]) =>
    shown.filter((tile) => tile.state === state).length;
  const rejected = having("rejected");
  return (
    <fieldset className="views-grid" data-count={count} aria-label="Directions">
      {compassRows.flat().map((facing) => {
        if (facing === null) {
          return (
            <div key="middle" className="views-count">
              <strong>
                {having("approved")} of {count} approved
              </strong>
              {rejected > 0 ? (
                <span data-redo>{rejected} to redo</span>
              ) : (
                <span>Same camera, {countWord(count)} facings</span>
              )}
            </div>
          );
        }
        const tile = tiles.get(facing);
        if (tile === undefined || !facings.includes(facing)) {
          return <span key={facing} />;
        }
        const { short, name } = facingWords[facing];
        const picture = tilePicture(tile);
        return (
          <button
            key={facing}
            type="button"
            className="views-tile"
            data-state={tile.state}
            ref={(button) => {
              if (button !== null) {
                buttons.current.set(facing, button);
              }
            }}
            aria-label={`${name}, ${stateWords[tile.state].toLowerCase()}`}
            aria-pressed={facing === selected}
            tabIndex={facing === selected ? 0 : -1}
            onClick={() => {
              onSelect(facing);
            }}
            onKeyDown={(event) => {
              const next = facingAfterKey(facing, event.key, facings);
              if (next !== undefined) {
                event.preventDefault();
                onSelect(next);
                buttons.current.get(next)?.focus();
              }
            }}
          >
            {picture ? (
              <ViewPicture
                place={place}
                source={picture}
                alt=""
                box={208}
                pixels={pixels}
              />
            ) : (
              <span className="views-tile-empty">{emptyWords[tile.state]}</span>
            )}
            <span className="views-tile-facing">{short}</span>
            <span className="views-tile-status">
              {tile.state === "approved" && (
                <CheckIcon size={18} strokeWidth={2.8} aria-hidden="true" />
              )}
              {tile.state !== "approved" && tile.state !== "missing" && (
                <ViewStatus state={tile.state} />
              )}
            </span>
            <span className="views-tile-id">{tileId(tile)}</span>
          </button>
        );
      })}
    </fieldset>
  );
}
