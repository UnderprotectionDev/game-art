import type {
  Tileset,
  TilesetCover,
  TilesetInspection,
  TilesetRevision,
} from "@gameartcraft/contracts";
import { tilesetErrors, tilesetErrorSchema } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";

import type { CoreQueryUtils } from "../../../ipc/client";
import { idleJobPollMs } from "../../jobs/ui/job-queries";
import type {
  Picture,
  SetPicture,
  TextureCandidate,
  TileAtlas,
} from "./tileset-models";

type Tilesets = CoreQueryUtils["tilesets"];
export type PlatformDetail = Extract<
  TilesetInspection["detail"],
  { kind: "platform" }
>;
export type TerrainDetail = Extract<
  TilesetInspection["detail"],
  { kind: "terrain" }
>;

/** What a step or an approval sends back. */
export interface SeenRef {
  resultId: string;
  sha256: string;
}
export interface SeenTerrain extends SeenRef {
  atlas: TileAtlas;
  detail: TerrainDetail;
}

/** One result as the core cut and checked it. */
export type SeenResult = SeenRef &
  (
    | { kind: "platform"; atlas: TileAtlas; detail: PlatformDetail }
    | {
        kind: "texture";
        source: Picture;
        prepared: Picture;
        seams: TextureCandidate["seams"];
        terrainEligible: boolean;
      }
  );

const sheetOf = (
  { image, width, height, tileSize }: TilesetInspection,
  columns: number
): TileAtlas => ({
  src: image,
  width,
  height,
  tile: { width: tileSize, height: tileSize },
  pitch: tileSize,
  columns,
});

function readTerrain(inspection: TilesetInspection): SeenTerrain {
  const { resultId, sha256, detail } = inspection;
  if (detail.kind !== "terrain") {
    throw new TypeError("This result is not a terrain.");
  }
  return {
    resultId,
    sha256,
    detail,
    atlas: sheetOf(inspection, detail.atlas.columns),
  };
}

function readInspection(inspection: TilesetInspection): SeenResult {
  const { resultId, sha256, width, height, image, source, detail } = inspection;
  if (detail.kind === "terrain") {
    throw new TypeError("This result is a terrain.");
  }
  if (detail.kind === "platform") {
    return {
      kind: "platform",
      resultId,
      sha256,
      detail,
      atlas: sheetOf(inspection, detail.atlas.columns),
    };
  }
  const { leftToRight, topToBottom } = detail.seams;
  return {
    kind: "texture",
    resultId,
    sha256,
    prepared: { src: image, width, height },
    source: { src: source ?? image, width, height },
    terrainEligible: detail.terrainEligible,
    seams: { leftToRight, ...(topToBottom && { topToBottom }) },
  };
}

export function tilesetListOptions(tilesets: Tilesets, projectId: string) {
  return tilesets.list.queryOptions({
    input: { projectId },
    retry: false,
    networkMode: "always",
    staleTime: idleJobPollMs,
  });
}

/** A result never changes, so one look at it lasts. */
export function inspectOptions(
  tilesets: Tilesets,
  projectId: string,
  resultId: string
) {
  return tilesets.inspect.queryOptions({
    input: { projectId, resultId },
    retry: false,
    networkMode: "always",
    staleTime: Number.POSITIVE_INFINITY,
    select: readInspection,
  });
}

export function inspectTerrainOptions(
  tilesets: Tilesets,
  projectId: string,
  resultId: string
) {
  return tilesets.inspect.queryOptions({
    input: { projectId, resultId },
    retry: false,
    networkMode: "always",
    staleTime: Number.POSITIVE_INFINITY,
    select: readTerrain,
  });
}

export function coverOptions(
  tilesets: Tilesets,
  projectId: string,
  resultId: string
) {
  return tilesets.cover.queryOptions({
    input: { projectId, resultId },
    retry: false,
    networkMode: "always",
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function coverPicture(cover: TilesetCover): SetPicture {
  return {
    atlas: {
      src: cover.image,
      width: 192,
      height: 32,
      tile: { width: 16, height: 16 },
      pitch: 16,
      columns: 12,
    },
    missing: [],
  };
}

export function tilesetErrorCode(error: unknown) {
  return tilesetErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  ).data;
}

export function tilesetErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ORPCError && error.code === "STORAGE_FULL") {
    return tilesetErrors.STORAGE_FULL.message;
  }
  const code = tilesetErrorCode(error);
  return code === undefined ? fallback : tilesetErrors[code].message;
}

export function activeRevision(
  tileset: Pick<Tileset, "revisions" | "activeRevisionId"> | undefined
): TilesetRevision | undefined {
  return tileset?.revisions.find(
    ({ revision }) => revision.revisionId === tileset.activeRevisionId
  );
}
