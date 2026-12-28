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
