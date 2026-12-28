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

/** One result as the core cut and checked it. */
export type SeenResult = { resultId: string; sha256: string } & (
  | { kind: "platform"; atlas: TileAtlas; detail: PlatformDetail }
  | {
      kind: "texture";
      source: Picture;
      prepared: Picture;
      seams: TextureCandidate["seams"];
    }
);

function readInspection({
  resultId,
  sha256,
  width,
  height,
  tileSize,
  image,
  source,
  detail,
}: TilesetInspection): SeenResult {
  if (detail.kind === "platform") {
    return {
      kind: "platform",
      resultId,
      sha256,
      detail,
      atlas: {
        src: image,
        width,
        height,
        tile: { width: tileSize, height: tileSize },
        pitch: tileSize,
        columns: detail.atlas.columns,
      },
    };
  }
  const { leftToRight, topToBottom } = detail.seams;
  return {
    kind: "texture",
    resultId,
    sha256,
    prepared: { src: image, width, height },
    source: { src: source ?? image, width, height },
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
