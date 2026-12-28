import type {
  TerrainOrigin,
  TerrainSource,
  TerrainSourceRef,
  TerrainSources,
  Tileset,
  TilesetCandidate,
  TilesetContent,
  TilesetRevision,
} from "@gameartcraft/contracts";

import { activeRevision } from "../tileset-data";

/** An approved texture that a terrain can be built from. */
export interface TerrainTexture extends TerrainSourceRef {
  name: string;
  /** From the project folder. */
  path: string;
  tileSize: number;
  artType: Tileset["artType"];
}

/** What the form hands over to the build. */
export interface TerrainPlan {
  name: string;
  upper: TerrainTexture;
  lower: TerrainTexture;
}

/** A saved terrain: the approved atlas, the newer one, or both. */
export interface TerrainEntry {
  id: string;
  name: string;
  tileSize: number;
  artType: Tileset["artType"];
  /** Not approved yet. */
  head?: TilesetCandidate & { terrain: TerrainOrigin };
  revision?: TilesetRevision & { terrain: TerrainOrigin };
}

const hasTerrain = <T extends { terrain?: TerrainOrigin }>(
  item: T | undefined
): item is T & { terrain: TerrainOrigin } => item?.terrain !== undefined;

/** Made from an AI answer. */
export type GeneratedTileset = Tileset & { content: TilesetContent };

const isGenerated = (tileset: Tileset): tileset is GeneratedTileset =>
  tileset.content.kind !== "terrain";

/** Terrains have no request and no slots, so they are read apart from the
 * tilesets an AI answer started. */
export function splitTilesets(saved: readonly Tileset[]) {
  return {
    generated: saved.filter(isGenerated),
    terrains: saved.flatMap((tileset): TerrainEntry[] => {
      if (isGenerated(tileset)) {
        return [];
      }
      const { id, name, tileSize, artType } = tileset;
      const [candidate] = tileset.candidates;
      const revision = activeRevision(tileset);
      return [
        {
          id,
          name: revision?.name ?? name,
          tileSize,
          artType,
          head: hasTerrain(candidate) ? candidate : undefined,
          revision: hasTerrain(revision) ? revision : undefined,
        },
      ];
    }),
  };
}

export type ApprovedTerrain = NonNullable<TerrainEntry["revision"]>;
export type NewTerrainAtlas = NonNullable<TerrainEntry["head"]>;

/** The approved atlas still holds a texture that has changed since. */
export function isOutOfDate({ upper, lower }: TerrainOrigin) {
  return upper.now.state !== "same" || lower.now.state !== "same";
}

/** The short file name on screen: "Forest Grass" is "forest-grass.png". The
 * real path belongs in a tooltip. */
export function textureFile(name: string) {
  const stem = name
    .trim()
    .toLowerCase()
    .replaceAll(/[\s/\\:*?"<>|]+/gu, "-");
  return `${stem}.png`;
}

function sourceNow(source: TerrainSource): TerrainSourceRef | undefined {
  const { now } = source;
  if (now.state === "unusable") {
    return undefined;
  }
  const { revision, sha256 } = now.state === "changed" ? now : source;
  return { revision, sha256 };
}

/** Both textures as they are now, or nothing when one can't be used. */
export function sourcesNow(origin: TerrainOrigin): TerrainSources | undefined {
  const upper = sourceNow(origin.upper);
  const lower = sourceNow(origin.lower);
  return upper && lower && { upper, lower };
}
