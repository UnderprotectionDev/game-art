import type { TerrainOrigin, TerrainSource } from "@gameartcraft/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { Picture } from "../tileset-models";
import type { TilesetsWorkspaceProps } from "../tilesets-workspace";
import type { SourceSide } from "./source-text";
import { pictureOf } from "./use-tile-run";

export type SourcePictures = Record<SourceSide, Picture | undefined>;

interface Atlas {
  orpc: TilesetsWorkspaceProps["orpc"];
  projectId: string;
  active: boolean;
  resultId: string;
}

/** The two textures as an atlas holds them. */
export function useSourcePictures({
  orpc,
  projectId,
  active,
  resultId,
}: Atlas): SourcePictures {
  const options = (source: SourceSide) => ({
    ...orpc.tilesets.terrainSource.queryOptions({
      input: { projectId, resultId, source, version: "inAtlas" },
    }),
    enabled: active,
    retry: false,
    networkMode: "always" as const,
    staleTime: Number.POSITIVE_INFINITY,
    placeholderData: keepPreviousData,
  });
  const upper = useQuery(options("upper")).data;
  const lower = useQuery(options("lower")).data;
  return {
    upper: upper && pictureOf(upper),
    lower: lower && pictureOf(lower),
  };
}

const versionOf = (now: TerrainSource["now"]) => {
  if (now.state === "unusable") {
    return now.sha256 ?? now.reason;
  }
  return now.state === "changed" ? now.sha256 : now.state;
};

/** The files behind an atlas as they are on disk now. An unchanged one is the
 * picture in the atlas. */
export function useSourcesNow(
  { orpc, projectId, active, resultId }: Atlas,
  terrain: TerrainOrigin,
  inAtlas: SourcePictures
) {
  const options = (source: SourceSide) => {
    const { now } = terrain[source];
    const base = orpc.tilesets.terrainSource.queryOptions({
      input: { projectId, resultId, source, version: "now" },
    });
    return {
      ...base,
      // The file can change again, and then the same question has a new answer.
      queryKey: [...base.queryKey, versionOf(now)],
      enabled: active && now.state !== "same",
      retry: false,
      networkMode: "always" as const,
      staleTime: Number.POSITIVE_INFINITY,
    };
  };
  const upper = useQuery(options("upper"));
  const lower = useQuery(options("lower"));
  const read = (side: SourceSide, { data, isError }: typeof upper) =>
    terrain[side].now.state === "same"
      ? { picture: inAtlas[side], failed: false }
      : { picture: data && pictureOf(data), failed: isError };
  return { upper: read("upper", upper), lower: read("lower", lower) };
}
