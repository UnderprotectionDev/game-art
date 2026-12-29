import type { Facing } from "@gameartcraft/contracts";
import { cn } from "@gameartcraft/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { Fragment } from "react";
import type { ReactNode } from "react";

import { shortId } from "../../../editor/ui/workspace/editor-env";
import type { ViewTile } from "./view-tiles";
import { compassRows, facingsOf, facingWords } from "./view-words";
import type { DirectionCount } from "./view-words";
import { countWord } from "./views-action";
import type { ViewsPlace } from "./views-data";
import { useFacingFocus } from "./views-keys";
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

/** The directions, each in its place on the compass, around `middle`. */
export function CompassGrid({
  tiles,
  facings,
  selected,
  middle,
  renderPicture,
  id,
  className,
  onSelect,
}: {
  tiles: ReadonlyMap<Facing, Pick<ViewTile, "state">>;
  facings: readonly Facing[];
  selected: Facing;
  middle: ReactNode;
  /** The picture of a direction, or why it has none. */
  renderPicture: (facing: Facing) => ReactNode;
  id: (facing: Facing) => string;
  className?: string;
  onSelect: (facing: Facing) => void;
}) {
  const focus = useFacingFocus(facings, onSelect);
  return (
    <fieldset
      className={cn("views-grid", className)}
      data-count={facings.length}
      aria-label="Directions"
    >
      {compassRows.flat().map((facing) => {
        if (facing === null) {
          return <Fragment key="middle">{middle}</Fragment>;
        }
        const tile = tiles.get(facing);
        if (tile === undefined || !facings.includes(facing)) {
          return <span key={facing} />;
        }
        const { short, name } = facingWords[facing];
        return (
          <button
            key={facing}
            type="button"
            className="views-tile"
            data-state={tile.state}
            ref={(button) => {
              focus.connect(facing, button);
            }}
            aria-label={`${name}, ${stateWords[tile.state].toLowerCase()}`}
            aria-pressed={facing === selected}
            tabIndex={facing === selected ? 0 : -1}
            onClick={() => {
              onSelect(facing);
            }}
            onKeyDown={(event) => {
              focus.move(facing, event);
            }}
          >
            {renderPicture(facing)}
            <span className="views-tile-facing">{short}</span>
            <span className="views-tile-status">
              {tile.state === "approved" && (
                <CheckIcon size={18} strokeWidth={2.8} aria-hidden="true" />
              )}
              {tile.state !== "approved" && tile.state !== "missing" && (
                <ViewStatus state={tile.state} />
              )}
            </span>
            <span className="views-tile-id">{id(facing)}</span>
          </button>
        );
      })}
    </fieldset>
  );
}

/** The views around their count. */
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
  const facings = facingsOf(count);
  const shown = facings.flatMap((facing) => tiles.get(facing) ?? []);
  const having = (state: ViewTile["state"]) =>
    shown.filter((tile) => tile.state === state).length;
  const rejected = having("rejected");
  return (
    <CompassGrid
      tiles={tiles}
      facings={facings}
      selected={selected}
      onSelect={onSelect}
      middle={
        <div className="views-count">
          <strong>
            {having("approved")} of {count} approved
          </strong>
          {rejected > 0 ? (
            <span data-redo>{rejected} to redo</span>
          ) : (
            <span>Same camera, {countWord(count)} facings</span>
          )}
        </div>
      }
      renderPicture={(facing) => {
        const tile = tiles.get(facing);
        const source = tile && tilePicture(tile);
        return source ? (
          <ViewPicture
            place={place}
            source={source}
            alt=""
            box={208}
            pixels={pixels}
          />
        ) : (
          <span className="views-tile-empty">
            {tile && emptyWords[tile.state]}
          </span>
        );
      }}
      id={(facing) => {
        const tile = tiles.get(facing);
        return tile ? tileId(tile) : "";
      }}
    />
  );
}
