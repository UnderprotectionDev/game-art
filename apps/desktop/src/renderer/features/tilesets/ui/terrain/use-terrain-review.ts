import { useSelector } from "@tanstack/react-store";
import { useMemo } from "react";

import type { SeenTerrain } from "../tileset-data";
import type { TileLayout } from "../tileset-models";
import type { GroundMark } from "./terrain-ground";
import {
  brokenEdges,
  brokenJoins,
  brokenSpots,
  closeUpJoin,
  groundWith,
  isJoin,
  isSpot,
  spotsOf,
} from "./terrain-joins";
import type {
  BrokenEdge,
  BrokenSpot,
  Spot,
  TerrainJoin,
} from "./terrain-joins";
import { groundSize, terrainGround } from "./terrain-layout";
import type { TerrainStore } from "./terrain-state";

/** `pinned` is marked in the dock: the user's tile, or one that breaks. A
 * matched tile is only marked on the ground. */
function markedTile(
  picked: number | null | undefined,
  broken: BrokenEdge | undefined,
  matched: SeenTerrain["detail"]["matched"]
) {
  if (picked === undefined) {
    return { pinned: broken?.tile, tile: broken?.tile ?? matched?.tile };
  }
  const pinned = picked ?? undefined;
  return { pinned, tile: pinned };
}

function shownSpots(
  layout: TileLayout,
  tile: number | undefined,
  ownBroken: readonly BrokenSpot[]
): readonly Spot[] {
  if (tile === undefined) {
    return [];
  }
  return ownBroken.length > 0 ? ownBroken : spotsOf(layout, tile);
}

/** The tile and the place that are marked on the ground. */
function groundFocus(
  picked: number | null | undefined,
  /** Kept while the ground changes, so a repaired tile stays in view. */
  kept: Spot | undefined,
  { detail: { matched } }: SeenTerrain,
  layout: TileLayout,
  edges: readonly BrokenEdge[],
  broken: readonly BrokenSpot[]
) {
  const { pinned, tile } = markedTile(
    picked,
    (broken.find((item) => isSpot(item, kept)) ?? broken.at(0))?.edge ??
      edges.at(0),
    matched
  );
  const ownBroken = broken.filter(({ edge }) => edge.tile === tile);
  const spots = shownSpots(layout, tile, ownBroken);
  const place = Math.max(
    0,
    spots.findIndex((item) => isSpot(item, kept))
  );
  const spot = spots[place];
  const here = ownBroken.find((item) => isSpot(item, spot));
  const edge = here?.edge ?? edges.find((item) => item.tile === tile);
  const wasMatched =
    edge === undefined && matched?.tile === tile
      ? (matched ?? undefined)
      : undefined;
  const join = here?.join ?? edge?.joins[0];
  return {
    tile,
    pinned,
    spots,
    spot,
    place,
    edge,
    matched: wasMatched,
    closeUp:
      tile === undefined
        ? undefined
        : (join ?? closeUpJoin(layout, tile, spot, wasMatched?.side)),
    /** Which broken join on this ground is on screen. */
    brokenPlace: here === undefined ? -1 : broken.indexOf(here),
  };
}

/** What the user looks at: a ground and a tile on it, or one join. Without a
 * choice of the user it is the first thing that needs a look. */
export function useTerrainReview(store: TerrainStore, seen: SeenTerrain) {
  const { resultId, detail } = seen;
  const shape = useSelector(store, (state) => state.shape);
  const seed = useSelector(store, (state) => state.seed);
  const spot = useSelector(store, (state) => state.spot);
  const selected = useSelector(store, (state) => state.join);
  const picked = useSelector(store, (state) =>
    state.picked?.resultId === resultId ? state.picked.tile : undefined
  );
  const { setSeed, pickJoin, showSpot } = store.actions;
  const edges = useMemo(() => brokenEdges(detail), [detail]);
  const layout = useMemo(
    () => terrainGround(shape, seed, groundSize.columns, groundSize.rows),
    [shape, seed]
  );
  const broken = useMemo(() => brokenSpots(layout, edges), [layout, edges]);
  const everyBroken = useMemo(() => brokenJoins(edges), [edges]);
  const ground = groundFocus(picked, spot, seen, layout, edges, broken);
  const { pinned, spots, place, brokenPlace } = ground;

  const join: TerrainJoin | undefined =
    selected === undefined
      ? everyBroken.at(0)
      : {
          ...selected,
          pixels:
            everyBroken.find((item) => isJoin(item, { ...selected, pixels: 0 }))
              ?.pixels ?? 0,
        };
  const joinIndex = everyBroken.findIndex(
    (item) => join !== undefined && isJoin(item, join)
  );
  const joinEdge = edges.find(({ joins }) =>
    joins.some((item) => join !== undefined && isJoin(item, join))
  );
  const pick = (next: number | null, at?: Spot) => {
    store.actions.pick(resultId, next, at);
  };
  return {
    shape,
    seed,
    layout,
    edges,
    broken,
    ground,
    board: { join, joinIndex, edge: joinEdge, broken: everyBroken },
    setSeed,
    pick,
    /** The next place of the same tile. After its last place the tile is let
     * go, so one press more shows the ground without marks. */
    pickInDock: (next: number) => {
      if (next !== pinned) {
        pick(next);
      } else if (place + 1 < spots.length) {
        pick(next, spots[place + 1]);
      } else {
        pick(null);
      }
    },
    walk: (by: 1 | -1) => {
      const count = broken.length;
      const to =
        broken[brokenPlace === -1 ? 0 : (brokenPlace + by + count) % count];
      if (to !== undefined) {
        pick(to.edge.tile, to);
      }
    },
    pickJoin,
    walkJoins: (by: 1 | -1) => {
      const count = everyBroken.length;
      pickJoin(
        everyBroken[joinIndex === -1 ? 0 : (joinIndex + by + count) % count]
      );
    },
    /** The nearest sample ground that holds the selected pair. */
    showOnGround: () => {
      if (join === undefined) {
        return;
      }
      const tile = joinEdge?.tile ?? join.first;
      const found = groundWith(join, { shape, seed }, tile);
      if (found !== undefined) {
        showSpot(resultId, tile, found);
      }
    },
  };
}
export type TerrainReview = ReturnType<typeof useTerrainReview>;

/** Which places the ground marks. */
export function groundMarks({ broken, ground }: TerrainReview): GroundMark[] {
  const marks: GroundMark[] = broken.map(({ column, row, edge }) => ({
    column,
    row,
    side: edge.side,
  }));
  if (ground.edge === undefined) {
    marks.push(
      ...ground.spots.map(({ column, row }) => ({
        column,
        row,
        ...(ground.matched && { tone: "success" as const }),
      }))
    );
  }
  return marks;
}
