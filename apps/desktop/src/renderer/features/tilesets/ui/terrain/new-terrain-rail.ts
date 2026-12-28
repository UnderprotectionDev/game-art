import type { Tileset, TilesetCover } from "@gameartcraft/contracts";
import { TERRAIN_TILES } from "@gameartcraft/contracts";

import type { RailItem } from "../tileset-models";
import { isOutOfDate } from "./terrain-models";
import type { TerrainEntry } from "./terrain-models";

const railEdge = 48;

/** The result that stands for a terrain in the list: work that waits for the
 * user comes before the approved atlas. */
export const terrainCoverResult = ({ head, revision }: TerrainEntry) =>
  head?.resultId ?? revision?.result.resultId;

function status(
  { head, revision }: TerrainEntry,
  cover: TilesetCover | undefined
): RailItem["status"] {
  const terrain = head?.terrain ?? revision?.terrain;
  if (terrain !== undefined && isOutOfDate(terrain)) {
    return { state: "outOfDate" };
  }
  const tiles = cover?.faultTiles ?? 0;
  if (tiles > 0) {
    return { state: "breaks", tiles };
  }
  return head === undefined
    ? { state: "approved" }
    : { state: "review", count: 1 };
}

export function terrainRailItem(
  entry: TerrainEntry,
  cover: TilesetCover | undefined
): RailItem {
  return {
    id: entry.id,
    name: entry.name,
    kind: "terrain",
    tiles: TERRAIN_TILES,
    status: status(entry, cover),
    thumbnail: cover
      ? { src: cover.image, width: railEdge, height: railEdge }
      : null,
  };
}

/** Puts each terrain above the next older tileset. The saved list is newest
 * first; `others` holds the rows that jobs may have reordered. */
export function railOrder(
  others: readonly string[],
  terrains: readonly TerrainEntry[],
  saved: readonly Pick<Tileset, "id">[]
): string[] {
  const order = [...others];
  for (const { id } of terrains.toReversed()) {
    const at = saved.findIndex((item) => item.id === id);
    const older = saved.slice(at + 1).find((item) => order.includes(item.id));
    order.splice(older ? order.indexOf(older.id) : order.length, 0, id);
  }
  return order;
}
