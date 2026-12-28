import type { JoinBreak, TileLayout } from "./tileset-models";

export interface Place {
  tile: number;
  column: number;
  row: number;
}

export function layoutSize(layout: TileLayout) {
  return {
    columns: Math.max(0, ...layout.map((row) => row.length)),
    rows: layout.length,
  };
}

/** Every tile on the ground, in reading order. */
export function placesOf(layout: TileLayout): Place[] {
  return layout.flatMap((cells, row) =>
    cells.flatMap((tile, column) =>
      tile === null ? [] : [{ tile, column, row }]
    )
  );
}

/** Where a broken pair meets on this ground. */
export function brokenPlaces(
  layout: TileLayout,
  breaks: readonly JoinBreak[]
): (Place & Pick<JoinBreak, "side">)[] {
  return placesOf(layout).flatMap((place) =>
    breaks
      .filter(({ tile, neighbour, side }) => {
        const other =
          side === "right"
            ? layout[place.row]?.[place.column + 1]
            : layout[place.row + 1]?.[place.column];
        return tile === place.tile && other === neighbour;
      })
      .map(({ side }) => ({ ...place, side }))
  );
}

/** Which of a tile's places on this ground has the broken pair, from 0. */
export function brokenPlace(layout: TileLayout, join: JoinBreak) {
  const [found] = brokenPlaces(layout, [join]);
  const index = placesOf(layout)
    .filter(({ tile }) => tile === join.tile)
    .findIndex(
      ({ column, row }) => column === found?.column && row === found.row
    );
  return index === -1 ? undefined : index;
}

/** The width a tile is drawn at so that it fits `limit` and every pixel keeps
 * one size: a whole number of times larger, or a whole part of it. A size that
 * has no whole part close by stays at 1:1, as a half pixel would look like a
 * seam. */
export function wholeWidth(tile: number, limit: number) {
  if (tile <= limit) {
    return tile * Math.floor(limit / tile);
  }
  const least = Math.ceil(tile / limit);
  const part = Array.from(
    { length: least + 1 },
    (_, index) => least + index
  ).find((step) => tile % step === 0);
  return part === undefined ? tile : tile / part;
}
