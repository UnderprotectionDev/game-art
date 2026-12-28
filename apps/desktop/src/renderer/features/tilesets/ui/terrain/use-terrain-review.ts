import { useMemo, useState } from "react";

import type { SeenTerrain } from "../tileset-data";
import type { TileLayout } from "../tileset-models";
import type { GroundMark } from "./terrain-ground";
import {
  brokenEdges,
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
import { terrainGround, firstSeed, groundSize } from "./terrain-layout";
import type { GroundShape } from "./terrain-layout";

export type ReviewView = GroundShape | "joins";

interface Looking {
  view: ReviewView;
  shape: GroundShape;
  seed: number;
  /** The tile the user picked, in the result it was picked in. `null` after
   * the user let go of it. */
  picked?: { resultId: string; tile: number | null };
  spot?: Spot;
  join?: Pick<TerrainJoin, "direction" | "first" | "second">;
}

/** `undefined` without a choice of the user in this result. */
const pickedTile = ({ picked }: Looking, resultId: string) =>
  picked?.resultId === resultId ? picked.tile : undefined;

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
  looking: Looking,
  { resultId, detail: { matched } }: SeenTerrain,
  layout: TileLayout,
  edges: readonly BrokenEdge[],
  broken: readonly BrokenSpot[]
) {
  // Kept while the ground changes, so a repaired tile stays in view.
  const kept = looking.spot;
  const { pinned, tile } = markedTile(
    pickedTile(looking, resultId),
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
export function useTerrainReview(seen: SeenTerrain) {
  const { resultId, detail } = seen;
  const [looking, setLooking] = useState<Looking>({
    view: "path",
    shape: "path",
    seed: firstSeed,
  });
  const { view, shape, seed } = looking;
  const edges = useMemo(() => brokenEdges(detail.joins), [detail.joins]);
  const layout = useMemo(
    () => terrainGround(shape, seed, groundSize.columns, groundSize.rows),
    [shape, seed]
  );
  const broken = useMemo(() => brokenSpots(layout, edges), [layout, edges]);
  const brokenJoins = edges.flatMap(({ joins }) => joins);
  const ground = groundFocus(looking, seen, layout, edges, broken);
  const { pinned, spots, place, brokenPlace } = ground;

  const selected = looking.join;
  const join: TerrainJoin | undefined =
    selected === undefined
      ? brokenJoins.at(0)
      : {
          ...selected,
          pixels:
            brokenJoins.find((item) => isJoin(item, { ...selected, pixels: 0 }))
              ?.pixels ?? 0,
        };
  const joinIndex = brokenJoins.findIndex(
    (item) => join !== undefined && isJoin(item, join)
  );
  const joinEdge = edges.find(({ joins }) =>
    joins.some((item) => join !== undefined && isJoin(item, join))
  );
  const pick = (next: number | null, at?: Spot) => {
    setLooking({ ...looking, picked: { resultId, tile: next }, spot: at });
  };
  return {
    view,
    shape,
    seed,
    layout,
    edges,
    broken,
    ground,
    board: { join, joinIndex, edge: joinEdge, broken: brokenJoins },
    show: (next: ReviewView) => {
      setLooking({
        ...looking,
        view: next,
        shape: next === "joins" ? shape : next,
        spot: next === "joins" || next === shape ? looking.spot : undefined,
      });
    },
    setSeed: (next: number) => {
      setLooking({ ...looking, seed: next, spot: undefined });
    },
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
    pickJoin: (next: TerrainJoin) => {
      setLooking({ ...looking, join: next });
    },
    walkJoins: (by: 1 | -1) => {
      const count = brokenJoins.length;
      const to =
        brokenJoins[joinIndex === -1 ? 0 : (joinIndex + by + count) % count];
      setLooking({ ...looking, join: to });
    },
    /** The nearest sample ground that holds the selected pair. */
    showOnGround: () => {
      if (join === undefined) {
        return;
      }
      const next = joinEdge?.tile ?? join.first;
      const found = groundWith(join, { shape, seed }, next);
      if (found !== undefined) {
        setLooking({
          ...looking,
          view: found.shape,
          shape: found.shape,
          seed: found.seed,
          picked: { resultId, tile: next },
          spot: found.spot,
        });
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
