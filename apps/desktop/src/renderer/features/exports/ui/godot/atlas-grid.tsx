import type { GodotTilesetContent } from "@gameartcraft/contracts";
import type { KeyboardEvent, ReactNode } from "react";

import type { StyleVars } from "../../../tilesets/ui/components/tile-art";
import { useAtlas } from "./tileset-env";
import { placeOf, placeText, tileAt, tileNumbers } from "./tileset-words";

const steps: Partial<Record<string, readonly [x: number, y: number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const none: readonly number[] = [];

/** The tile a key leads to. Cells without a tile are stepped over. */
function nextTile(
  tileset: GodotTilesetContent,
  tiles: readonly number[],
  from: number,
  key: string
): number | null {
  if (key === "Home" || key === "End") {
    return tiles.at(key === "Home" ? 0 : -1) ?? null;
  }
  const step = steps[key];
  if (step === undefined) {
    return null;
  }
  const { columns, rows } = tileset.atlas;
  let { x, y } = placeOf(tileset, from);
  for (;;) {
    x += step[0];
    y += step[1];
    if (x < 0 || y < 0 || x >= columns || y >= rows) {
      return null;
    }
    const tile = tileAt(tileset, { x, y });
    if (tiles.includes(tile)) {
      return tile;
    }
  }
}

/** A delivered atlas with its tile grid. One tile is selected; the arrow keys
 * move to the ones beside it. */
export function AtlasGrid({
  tileset,
  label,
  scale,
  ground,
  tile: selected,
  empty = none,
  onSelect,
}: {
  tileset: GodotTilesetContent;
  /** What the atlas is, such as "On disk now". */
  label: string;
  /** CSS px for one picture pixel. */
  scale: number;
  ground: string;
  tile: number;
  /** Tiles without a picture. */
  empty?: readonly number[];
  onSelect: (tile: number) => void;
}) {
  const { atlas, failed } = useAtlas(tileset);
  const { atlas: size, tileSize } = tileset;
  const tiles = tileNumbers(tileset);
  const reached = tiles.includes(selected) ? selected : tiles[0];
  const style: StyleVars = {
    "--cell": `${tileSize * scale}px`,
    "--columns": size.columns,
    width: size.columns * tileSize * scale,
    height: size.rows * tileSize * scale,
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const next = nextTile(tileset, tiles, reached, event.key);
    if (next === null || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    event.preventDefault();
    onSelect(next);
    event.currentTarget.parentElement
      ?.querySelector<HTMLElement>(`[data-tile="${next}"]`)
      ?.focus();
  };
  let note: ReactNode = null;
  if (failed) {
    note = <p role="alert">This picture can’t be read.</p>;
  } else if (atlas === undefined) {
    note = <output>Reading the picture…</output>;
  }
  return (
    <div
      className="godot-atlas"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A fieldset can't be this grid.
      role="group"
      aria-label={`${label}, tiles`}
      data-ground={ground}
      data-smooth={scale < 1 || undefined}
      style={style}
    >
      {atlas && <img alt="" draggable={false} src={atlas.src} />}
      {note}
      {tiles.map((tile) => {
        const place = placeOf(tileset, tile);
        const missing = empty.includes(tile);
        return (
          <button
            key={tile}
            type="button"
            data-tile={tile}
            data-empty={missing || undefined}
            aria-label={`Tile ${placeText(place)}${missing ? ", empty" : ""}`}
            aria-pressed={tile === selected}
            tabIndex={tile === reached ? 0 : -1}
            style={{ gridColumn: place.x + 1, gridRow: place.y + 1 }}
            onKeyDown={handleKeyDown}
            onClick={() => {
              onSelect(tile);
            }}
          />
        );
      })}
    </div>
  );
}
