import { TERRAIN_TILES } from "@gameartcraft/contracts";
import type { TerrainPicture, TerrainSources } from "@gameartcraft/contracts";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";

import type { Picture } from "../tileset-models";
import type { TilesetsWorkspaceProps } from "../tilesets-workspace";

export const pictureOf = ({
  image,
  width,
  height,
}: TerrainPicture): Picture => ({ src: image, width, height });

/** Draws one tile after the other and then saves them all in one step. The
 * tiles stay when a step fails, so trying again goes on where it stopped. */
export function useTileRun({
  orpc,
  projectId,
  rebuiltId,
  sources,
  save: saveAtlas,
  onSaved,
}: {
  orpc: TilesetsWorkspaceProps["orpc"];
  projectId: string;
  /** The result that is rebuilt. Missing for a new terrain. */
  rebuiltId?: string;
  sources: TerrainSources;
  save: () => Promise<{ resultId: string }>;
  onSaved?: (resultId: string) => void;
}) {
  const queries = useQueryClient();
  const draw = useInfiniteQuery({
    ...orpc.tilesets.drawTerrain.infiniteOptions({
      input: (tile: number) => ({
        projectId,
        ...(rebuiltId !== undefined && { resultId: rebuiltId }),
        sources,
        tiles: [tile],
      }),
      initialPageParam: 1,
      getNextPageParam: (_last, pages) =>
        pages.length < TERRAIN_TILES ? pages.length + 1 : undefined,
    }),
    retry: false,
    networkMode: "always",
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
  const save = useMutation({
    networkMode: "always",
    mutationFn: saveAtlas,
    onSuccess: async () => {
      await Promise.all(
        [
          orpc.tilesets.list.queryKey({ input: { projectId } }),
          orpc.library.list.key(),
        ].map(async (queryKey) => {
          await queries.invalidateQueries({ queryKey });
        })
      );
    },
  });
  const tiles = (draw.data?.pages ?? []).map(pictureOf);

  const { fetchNextPage, isFetching, isError } = draw;
  const done = tiles.length;
  const drawn = done === TERRAIN_TILES;
  const { isIdle, mutate } = save;
  const finish = () => {
    mutate(undefined, {
      onSuccess: ({ resultId }) => {
        onSaved?.(resultId);
      },
    });
  };
  useEffect(() => {
    // A fast answer can come without a render in between, so the count of the
    // tiles starts the next one, not the end of a fetch.
    if (done > 0 && done < TERRAIN_TILES && !isFetching && !isError) {
      void fetchNextPage();
    }
  }, [fetchNextPage, done, isFetching, isError]);
  const saveDrawn = useEffectEvent(finish);
  useEffect(() => {
    if (drawn && isIdle) {
      saveDrawn();
    }
  }, [drawn, isIdle]);
  const error = save.isPending ? null : (save.error ?? draw.error);
  return {
    tiles,
    saving: drawn && error === null,
    /** Why the screen can't be left. Once the atlas is saved it can, also when
     * it does not show up. */
    stay:
      drawn && error === null && !save.isSuccess
        ? "The finished atlas is being saved."
        : undefined,
    error: isFetching ? null : error,
    retry: () => {
      if (drawn) {
        finish();
      } else if (done === 0) {
        void draw.refetch();
      } else {
        void fetchNextPage();
      }
    },
  };
}
