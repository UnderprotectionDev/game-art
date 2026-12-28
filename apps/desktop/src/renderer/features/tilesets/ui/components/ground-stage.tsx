import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";

import { brokenPlaces, layoutSize, placesOf, wholeWidth } from "../tile-layout";
import type {
  GroundSelection,
  JoinBreak,
  TileAtlas,
  TileFact,
  TileLayout,
} from "../tileset-models";
import { tileName } from "../tileset-text";
import { GroundView, TileView } from "./tile-art";
import type { StyleVars } from "./tile-art";

/** Widest ground at full size, and the largest tile it is drawn with. */
const groundWidth = 768;
const groundCell = 64;

export interface GroundMarks {
  missing?: readonly number[];
  filled?: readonly number[];
  /** Tiles with art on a side that must stay open. */
  blocked?: readonly number[];
  breaks?: readonly JoinBreak[];
}

const noTiles: readonly number[] = [];
const noBreaks: readonly JoinBreak[] = [];

function markTone(tile: number, { missing, filled, blocked }: GroundMarks) {
  if (missing?.includes(tile) === true) {
    return "missing";
  }
  if (blocked?.includes(tile) === true) {
    return "blocked";
  }
  return filled?.includes(tile) === true ? "filled" : undefined;
}

const markNames = {
  missing: ", missing",
  blocked: ", an open side is not clear",
  filled: "",
};

const noMarks: GroundMarks = {};
const spot = ({ column, row }: { column: number; row: number }): StyleVars => ({
  "--column": column,
  "--row": row,
});

/** The sample ground. Pointing at a tile selects it; the dock below does the
 * same for the keyboard. */
export function SampleGround({
  atlas,
  tiles,
  layout,
  marks = noMarks,
  selection,
  scale = 1,
  onSelect,
}: {
  atlas: TileAtlas;
  tiles: readonly TileFact[];
  layout: TileLayout;
  marks?: GroundMarks;
  selection: GroundSelection;
  scale?: number;
  /** Without it the ground is only a picture. */
  onSelect?: (selection: GroundSelection) => void;
}) {
  const { columns, rows } = layoutSize(layout);
  const seen = new Map<number, number>();
  const places = placesOf(layout).map((place) => {
    const index = seen.get(place.tile) ?? 0;
    seen.set(place.tile, index + 1);
    return { ...place, index };
  });
  const cell =
    wholeWidth(
      atlas.tile.width,
      Math.min(groundCell, Math.floor(groundWidth / Math.max(1, columns)))
    ) * scale;
  const marked = places.filter(
    ({ tile }) =>
      tile === selection.tile ||
      marks.missing?.includes(tile) === true ||
      marks.blocked?.includes(tile) === true
  );
  const style: StyleVars = {
    "--full-cell": `${cell}px`,
    "--columns": columns,
    "--rows": rows,
  };
  return (
    <div
      className="tilesets-sample"
      style={style}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A picture with selectable parts, not a form group.
      role="group"
      aria-label="Ground"
    >
      <GroundView
        atlas={atlas}
        layout={layout}
        missing={marks.missing ?? noTiles}
      />
      {onSelect &&
        places.map(({ tile, column, row, index }) => (
          <button
            key={`${column}-${row}`}
            type="button"
            // The dock is the keyboard's way to the same tiles.
            tabIndex={-1}
            className="tilesets-sample-tile"
            style={spot({ column, row })}
            aria-label={`Tile ${tile}, place ${index + 1}`}
            title={tileName(
              tiles.find(({ number }) => number === tile) ?? {
                number: tile,
                description: "",
              }
            )}
            onClick={() => {
              onSelect({ tile, place: index });
            }}
          />
        ))}
      {brokenPlaces(layout, marks.breaks ?? noBreaks).map((join) => (
        <span
          key={`${join.column}-${join.row}-${join.side}`}
          aria-hidden="true"
          className="tilesets-sample-break"
          data-side={join.side}
          style={spot(join)}
        />
      ))}
      {marked.map(({ tile, column, row, index }) => (
        <span
          key={`${column}-${row}`}
          aria-hidden="true"
          className="tilesets-sample-mark"
          data-mark={markTone(tile, marks)}
          data-current={tile === selection.tile && index === selection.place}
          style={spot({ column, row })}
        />
      ))}
    </div>
  );
}

/** Every tile of the set, in number order. */
export function TileDock({
  atlas,
  tiles,
  marks = noMarks,
  selection,
  onSelect,
}: {
  atlas: TileAtlas;
  tiles: readonly TileFact[];
  marks?: GroundMarks;
  selection: GroundSelection;
  onSelect: (tile: number) => void;
}) {
  const large = tiles.length > 24;
  return (
    <ToggleGroup
      aria-label="Tiles in the set"
      className="tilesets-dock"
      data-large={large || undefined}
      value={[String(selection.tile)]}
      onValueChange={([next]) => {
        // A press on the chosen tile moves on to its next place.
        onSelect(next === undefined ? selection.tile : Number(next));
      }}
    >
      {tiles.map((fact) => {
        const mark = markTone(fact.number, marks);
        return (
          <ToggleGroupItem
            key={fact.number}
            value={String(fact.number)}
            data-mark={mark}
            title={tileName(fact)}
            aria-label={`${tileName(fact)}${mark === undefined ? "" : markNames[mark]}`}
          >
            {mark !== "missing" && (
              <TileView
                atlas={atlas}
                tile={fact.number}
                size={large ? 32 : 48}
              />
            )}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}

/** The next selection when a tile is picked in the dock. */
export function nextSelection(
  layout: TileLayout,
  selection: GroundSelection,
  tile: number
): GroundSelection {
  if (tile !== selection.tile) {
    return { tile, place: 0 };
  }
  const places = placesOf(layout).filter((place) => place.tile === tile).length;
  return { tile, place: places === 0 ? 0 : (selection.place + 1) % places };
}
