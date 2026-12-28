import type {
  GodotTilesetContent,
  GodotTilesetView,
} from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useMemo } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import type { TileAtlas } from "../../../tilesets/ui/tileset-models";

/** An approved tileset, and the ways back to it. */
export interface TilesetPlace {
  assetId: string;
  revision: { revisionId: string; number: number };
  name: string;
  /** The approved picture itself. */
  resultId: string;
  /** Pixel art needs Godot's nearest filter. */
  pixelArt: boolean;
  /** Goes to all tilesets. */
  onLeave: () => void;
  /** Goes back to the tileset, where an old atlas can be rebuilt. */
  onBack: () => void;
}

/** What only the delivery of a tileset has. */
interface TilesetEnv {
  orpc: Pick<CoreQueryUtils, "exports" | "tilesets">;
  projectId: string;
  place: TilesetPlace;
  view: GodotTilesetView;
}

const Env = createContext<TilesetEnv | null>(null);
export const TilesetProvider = Env.Provider;

export function useTileset() {
  const env = useContext(Env);
  if (env === null) {
    throw new Error("Tileset parts must render inside a tileset delivery");
  }
  return env;
}

/** The picture a delivery of this content writes, cut into its tiles. */
export function useAtlas({ revision, tileSize, atlas }: GodotTilesetContent) {
  const { orpc, projectId, view } = useTileset();
  const { data, isError } = useQuery(
    orpc.exports.godotTilesetPicture.queryOptions({
      input: {
        projectId,
        assetId: view.assetId,
        revisionId: revision.revisionId,
      },
      networkMode: "always",
      retry: false,
      staleTime: Number.POSITIVE_INFINITY,
    })
  );
  const { columns } = atlas;
  const picture = useMemo(
    (): TileAtlas | undefined =>
      data && {
        src: data.image,
        width: data.width,
        height: data.height,
        tile: { width: tileSize, height: tileSize },
        pitch: tileSize,
        columns,
      },
    [columns, data, tileSize]
  );
  return { atlas: picture, failed: isError };
}
