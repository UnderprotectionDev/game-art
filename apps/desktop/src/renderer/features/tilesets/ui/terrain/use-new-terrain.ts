import type { TerrainPicture, Tileset } from "@gameartcraft/contracts";
import { useQueries, useQuery } from "@tanstack/react-query";

import {
  inspectOptions,
  tilesetErrorCode,
  tilesetErrorMessage,
} from "../tileset-data";
import type { TilesetEntry } from "../tileset-entries";
import type { TileAtlas, TilesetDraft } from "../tileset-models";
import type {
  TilesetEditing,
  TilesetsWorkspaceProps,
} from "../tilesets-workspace";
import { useTilesetSteps } from "../use-tileset-steps";
import {
  fits,
  listedTextures,
  misfitReasons,
  pickedTextures,
  terrainChecks,
  terrainFixes,
  terrainName,
  terrainRef,
  tileText,
  waitingTextures,
} from "./new-terrain-model";
import type {
  ListedTexture,
  NewTerrainModel,
  SeenTexture,
  TerrainPreview,
} from "./new-terrain-model";
import { everyTile } from "./terrain-layout";
import { splitTilesets } from "./terrain-models";

type Orpc = TilesetsWorkspaceProps["orpc"];

/** Stays the same object for one answer, so the ground is painted once. */
const previewAtlas = ({
  image,
  width,
  height,
  tileSize,
}: TerrainPicture): TileAtlas => ({
  src: image,
  width,
  height,
  tile: { width: tileSize, height: tileSize },
  pitch: tileSize,
  columns: 8,
});

/** The inspections of the picked textures. */
function usePickedInspections(
  { tilesets }: Orpc,
  projectId: string,
  textures: readonly ListedTexture[],
  enabled: boolean
) {
  const reads = useQueries({
    queries: textures.map(({ resultId }) => ({
      ...inspectOptions(tilesets, projectId, resultId),
      enabled,
    })),
  });
  return {
    seen: reads.map(({ data }): SeenTexture | undefined =>
      data?.kind === "texture" ? data : undefined
    ),
    error: reads.find(({ error }) => error !== null)?.error,
    refetch: async () => {
      await Promise.all(reads.map(async ({ refetch }) => await refetch()));
    },
  };
}

function useTerrainFixes(
  orpc: Orpc,
  projectId: string,
  {
    picked: { upper, lower },
    seen,
    textures,
    misfit,
    enabled,
  }: {
    picked: Pick<NewTerrainModel, "upper" | "lower">;
    seen: readonly (SeenTexture | undefined)[];
    textures: readonly ListedTexture[];
    misfit: NewTerrainModel["misfit"];
    enabled: boolean;
  }
) {
  const retained = [upper, lower]
    .filter((texture) => texture !== undefined)
    .filter((_, index) => seen[index]?.terrainEligible === true);
  const alternatives =
    misfit === undefined
      ? []
      : textures.filter(
          (texture) =>
            texture.id !== upper?.id &&
            texture.id !== lower?.id &&
            retained.some((keep) => fits(keep, texture))
        );
  const checked = usePickedInspections(orpc, projectId, alternatives, enabled);
  const eligible = new Set(retained.map(({ id }) => id));
  for (const [index, texture] of alternatives.entries()) {
    if (checked.seen[index]?.terrainEligible === true) {
      eligible.add(texture.id);
    }
  }
  return upper !== undefined && lower !== undefined && misfit !== undefined
    ? terrainFixes(misfit, upper, lower, alternatives, eligible)
    : undefined;
}

function usePreview(
  { tilesets }: Orpc,
  projectId: string,
  { upper, lower }: Pick<NewTerrainModel, "upper" | "lower">,
  enabled: boolean
) {
  const pair = upper && lower && { upper, lower };
  return useQuery({
    ...tilesets.drawTerrain.queryOptions({
      input: {
        projectId,
        sources: {
          upper: terrainRef(pair?.upper ?? unpicked),
          lower: terrainRef(pair?.lower ?? unpicked),
        },
        tiles: everyTile,
      },
      retry: false,
      networkMode: "always",
      staleTime: Number.POSITIVE_INFINITY,
    }),
    select: previewAtlas,
    enabled: enabled && pair !== undefined,
  });
}
/** Only fills the key of a query that is off. */
const unpicked = {
  revision: { assetId: "", revisionId: "", sourceId: "", sha256: "" },
  sha256: "",
};

function blockedReason(
  {
    list,
    upper,
    lower,
    misfit,
    preview,
  }: Pick<NewTerrainModel, "list" | "upper" | "lower" | "misfit" | "preview">,
  checking: boolean
) {
  if (list === "loading") {
    return "Reading your textures…";
  }
  if (list === "failed") {
    return "Your textures could not be read.";
  }
  if (upper === undefined || lower === undefined) {
    return "Approve two textures first.";
  }
  if (misfit !== undefined) {
    return misfitReasons[misfit];
  }
  if (preview.state === "failed") {
    return "Look at the preview first.";
  }
  return preview.state === "ready" && !checking
    ? undefined
    : "Getting the preview ready…";
}

/** The new terrain form: the approved textures, how the picked two fit and
 * what they will look like together. */
export function useNewTerrain({
  orpc,
  projectId,
  enabled,
  draft,
  saved,
  entries,
  covers,
  onEdit,
}: {
  orpc: Orpc;
  projectId: string;
  enabled: boolean;
  draft: TilesetDraft["terrain"];
  saved: {
    data?: readonly Tileset[];
    isError: boolean;
    refetch: () => Promise<unknown>;
  };
  entries: readonly TilesetEntry[];
  covers: ReadonlyMap<string, string>;
  /** Opens the new size in the Editor, on top of its texture. */
  onEdit: (tilesetId: string, editing: TilesetEditing) => void;
}) {
  const textures = listedTextures(splitTilesets(saved.data ?? []).generated);
  const picked = pickedTextures(textures, draft);
  const { upper, lower } = picked;
  const inspected = usePickedInspections(
    orpc,
    projectId,
    [upper, lower].filter((texture) => texture !== undefined),
    enabled
  );
  const { checks, misfit } = terrainChecks(picked, inspected.seen);
  const paired = upper !== undefined && lower !== undefined;
  const fixes = useTerrainFixes(orpc, projectId, {
    picked,
    seen: inspected.seen,
    textures,
    misfit,
    enabled,
  });
  const drawn = usePreview(
    orpc,
    projectId,
    picked,
    enabled && checks.every(({ state }) => state === "pass")
  );
  const steps = useTilesetSteps(orpc, projectId);

  let list: NewTerrainModel["list"] = "ready";
  if (saved.data === undefined) {
    list = saved.isError ? "failed" : "loading";
  }
  const error = inspected.error ?? drawn.error;
  let preview: TerrainPreview = { state: "loading" };
  if (!paired) {
    preview = { state: "none" };
  } else if (error !== null && error !== undefined) {
    preview = {
      state: "failed",
      changed: tilesetErrorCode(error) === "SOURCE_CHANGED",
      reason: tilesetErrorMessage(
        error,
        "This device could not draw the preview. The textures are still there."
      ),
    };
  } else if (drawn.data !== undefined) {
    preview = { state: "ready", atlas: drawn.data };
  }
  const blocked = blockedReason(
    { list, upper, lower, misfit, preview },
    checks.some(({ state }) => state === "wait")
  );
  const [failedSize] = [upper, lower].flatMap(
    (texture) => (texture && steps.errorOf(texture.resultId)) ?? []
  );
  const model: NewTerrainModel = {
    ...picked,
    list,
    textures,
    waiting: waitingTextures(entries),
    covers,
    pictures: {
      upper: inspected.seen[0]?.prepared,
      lower: inspected.seen[1]?.prepared,
    },
    checks,
    misfit,
    fixes,
    blocked,
    plan:
      paired && blocked === undefined
        ? { name: terrainName(upper, lower), upper, lower }
        : undefined,
    preview,
    resize: {
      pending:
        steps.pending?.action === "resize" ||
        inspected.seen.includes(undefined),
      error: failedSize,
      unread: inspected.error
        ? tilesetErrorMessage(inspected.error, "A texture could not be read.")
        : undefined,
    },
  };
  return {
    model,
    onRead: () => {
      void (async () => {
        // The list knows which file is there now.
        await saved.refetch();
        await Promise.all([
          ...(inspected.error === undefined ? [] : [inspected.refetch()]),
          ...(drawn.isError ? [drawn.refetch()] : []),
        ]);
      })();
    },
    onResize: (texture: ListedTexture, tileSize: number) => {
      const seen = inspected.seen.find(
        (item) => item?.resultId === texture.resultId
      );
      if (seen !== undefined) {
        steps.openResized(seen, tileSize, (input) => {
          onEdit(texture.id, {
            input,
            hd: texture.artType === "hd",
            checkLabel: "Check this texture",
            origin: {
              breadcrumb: `Tilesets › ${texture.name}`,
              title: `Edit ${texture.name}, ${tileText(tileSize)}`,
              subtitle: "Texture",
              inputLabel: tileText(tileSize),
            },
          });
        });
      }
    },
  };
}
export type NewTerrain = ReturnType<typeof useNewTerrain>;
