import type { TerrainPicture } from "@gameartcraft/contracts";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { TilesetsButton } from "../components/controls";
import { PictureView } from "../components/tile-art";
import type { StyleVars } from "../components/tile-art";
import { placesOf } from "../tile-layout";
import type { Picture } from "../tileset-models";
import { sizeText } from "../tileset-text";
import type { TilesetsWorkspaceProps } from "../tilesets-workspace";
import { spaceText, terrainFault } from "./terrain-faults";
import type { TerrainFault } from "./terrain-faults";
import { TerrainFrame, TerrainLineage } from "./terrain-frame";
import type { TerrainStatus } from "./terrain-frame";
import { GroundStage } from "./terrain-ground";
import { firstSeed, groundSize, terrainGround } from "./terrain-layout";
import type { GroundShape } from "./terrain-layout";
import { textureFile } from "./terrain-models";
import type { TerrainPlan, TerrainTexture } from "./terrain-models";
import {
  SourceRow,
  TerrainFacts,
  TerrainPanel,
  TerrainSection,
} from "./terrain-parts";
import type { TerrainFact } from "./terrain-parts";
import { usualScale } from "./terrain-zoom";

export interface BuildingTerrainProps {
  orpc: TilesetsWorkspaceProps["orpc"];
  projectId: string;
  plan: TerrainPlan;
  /** Back to the form with the same draft. Nothing was saved. */
  onStop: () => void;
  /** The saved atlas; its id is also the id of the new terrain. */
  onBuilt: (terrainId: string) => void;
}

const total = 32;
const everyTile = Array.from({ length: total }, (_, index) => index + 1);
/** Every corner of this tile is covered, so it is the upper texture. Tile 1
 * is the lower one. */
const upperTile = 16;

const pictureOf = ({ image, width, height }: TerrainPicture): Picture => ({
  src: image,
  width,
  height,
});

const sourceOf = ({ revision, sha256 }: TerrainTexture) => ({
  revision,
  sha256,
});
const sourcesOf = ({ upper, lower }: TerrainPlan) => ({
  upper: sourceOf(upper),
  lower: sourceOf(lower),
});

/** Draws one tile after the other and then saves them all in one step. The
 * tiles stay when a step fails, so trying again goes on where it stopped. */
function useTerrainBuild({
  orpc,
  projectId,
  plan,
  onBuilt,
}: BuildingTerrainProps) {
  const queries = useQueryClient();
  const sources = useMemo(() => sourcesOf(plan), [plan]);
  const draw = useInfiniteQuery({
    ...orpc.tilesets.drawTerrain.infiniteOptions({
      input: (tile: number) => ({ projectId, sources, tiles: [tile] }),
      initialPageParam: 1,
      getNextPageParam: (_last, pages) =>
        pages.length < total ? pages.length + 1 : undefined,
    }),
    retry: false,
    networkMode: "always",
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
  const save = useMutation({
    networkMode: "always",
    mutationFn: async () =>
      await orpc.tilesets.buildTerrain.call({
        input: { projectId, name: plan.name, sources },
      }),
    onSuccess: async () => {
      await queries.invalidateQueries({
        queryKey: orpc.tilesets.list.queryKey({ input: { projectId } }),
      });
    },
  });
  const tiles = (draw.data?.pages ?? []).map(pictureOf);

  const { fetchNextPage, isFetching, isError } = draw;
  const done = tiles.length;
  const drawn = done === total;
  const { isIdle, mutate } = save;
  const finish = () => {
    mutate(undefined, {
      onSuccess: ({ resultId }) => {
        onBuilt(resultId);
      },
    });
  };
  useEffect(() => {
    // A fast answer can come without a render in between, so the count of the
    // tiles starts the next one, not the end of a fetch.
    if (done > 0 && done < total && !isFetching && !isError) {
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
    fault: error === null || isFetching ? undefined : terrainFault(error),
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

/** The upper texture, before its own tile is drawn. */
function useUpperPicture({ orpc, projectId, plan }: BuildingTerrainProps) {
  const { data } = useQuery({
    ...orpc.tilesets.drawTerrain.queryOptions({
      input: { projectId, sources: sourcesOf(plan), tiles: [upperTile] },
    }),
    retry: false,
    networkMode: "always",
    staleTime: Number.POSITIVE_INFINITY,
  });
  return data && pictureOf(data);
}

type BuildView = "tiles" | GroundShape;
const views = [
  ["tiles", "Tiles"],
  ["path", "Path"],
  ["island", "Island"],
] as const;

/** A tile of the grid next to its width on the ground. */
const gridScale = 1.625;
const gridGap = 12;
const columns = 8;

function TileGrid({
  tiles,
  cell,
  busy,
}: {
  tiles: readonly Picture[];
  cell: number;
  busy: boolean;
}) {
  const style: StyleVars = { "--tile": `${cell}px` };
  return (
    <div className="terrain-grid-scroll">
      <div
        className="terrain-grid"
        style={style}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The tiles themselves show the progress.
        role="progressbar"
        aria-label="Tiles done"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={tiles.length}
        aria-valuetext={`${tiles.length} of ${total}`}
      >
        {everyTile.map((tile, index) => {
          const picture = tiles[index];
          return picture === undefined ? (
            <span
              key={tile}
              data-next={(busy && index === tiles.length) || undefined}
            />
          ) : (
            <PictureView
              key={tile}
              picture={{ ...picture, scale: cell / picture.width }}
              width={cell}
              height={cell}
            />
          );
        })}
      </div>
    </div>
  );
}

function BuiltGround({
  shape,
  tiles,
  cell,
}: {
  shape: GroundShape;
  tiles: readonly Picture[];
  cell: number;
}) {
  const layout = useMemo(
    () => terrainGround(shape, firstSeed, groundSize.columns, groundSize.rows),
    [shape]
  );
  return (
    <GroundStage layout={layout} cell={cell}>
      {placesOf(layout).map(({ tile, column, row }) => {
        const picture = tiles[tile - 1];
        const style: StyleVars = { "--column": column, "--row": row };
        return (
          <span
            key={`${column}-${row}`}
            className="terrain-piece"
            style={style}
            data-empty={picture === undefined || undefined}
          >
            {picture !== undefined && (
              <PictureView
                picture={{ ...picture, scale: cell / picture.width }}
                width={cell}
                height={cell}
              />
            )}
          </span>
        );
      })}
    </GroundStage>
  );
}

const shownSource = (
  { name, path }: TerrainTexture,
  picture: Picture | undefined
) => ({ name, path, note: textureFile(name), picture });

function buildStatus(
  done: number,
  saving: boolean,
  fault: TerrainFault | undefined
): TerrainStatus {
  if (fault !== undefined) {
    return {
      tone: "warning",
      title:
        done === total
          ? "The atlas couldn't be saved"
          : `Tile ${done + 1} couldn't be made`,
      detail: fault.detail,
    };
  }
  return saving
    ? {
        tone: "muted",
        title: "Checking the joins and saving",
        detail: "No request is sent",
      }
    : {
        tone: "muted",
        title: `Building tile ${Math.min(total, done + 1)} of ${total}`,
        detail: "No request is sent",
        quiet: true,
      };
}

function storageFacts({ storage }: TerrainFault): TerrainFact[] {
  if (storage === undefined) {
    return [];
  }
  const { neededBytes, freeBytes } = storage;
  return [
    { label: "Needed", value: spaceText(neededBytes, "ceil") },
    ...(freeBytes === undefined
      ? []
      : [
          {
            label: "Free",
            value: spaceText(freeBytes, "floor"),
            tone: "warning" as const,
          },
        ]),
  ];
}

/** Draws the 32 tiles one by one, then saves the atlas. */
export function BuildingTerrain(props: BuildingTerrainProps) {
  const { plan, onStop } = props;
  const { upper, lower } = plan;
  const { tileSize } = upper;
  const { tiles, saving, fault, retry } = useTerrainBuild(props);
  const upperPicture = useUpperPicture(props);
  const [view, setView] = useState<BuildView>("tiles");
  const [scale, setScale] = useState(usualScale(tileSize));
  const cell = tileSize * scale;
  const gridCell = Math.round(cell * gridScale);
  const done = tiles.length;
  let badge = "Building";
  if (fault !== undefined) {
    badge = "Not saved";
  } else if (saving) {
    badge = "Saving";
  }
  const sources = [
    shownSource(upper, upperPicture),
    shownSource(lower, tiles[0]),
  ] as const;
  const size = sizeText({ width: tileSize, height: tileSize });
  let action: ReactNode = (
    <TilesetsButton
      size="small"
      disabledReason={saving ? "The finished atlas is being saved." : undefined}
      onClick={onStop}
    >
      Stop
    </TilesetsButton>
  );
  if (fault !== undefined) {
    action = (
      <div className="terrain-row">
        <TilesetsButton size="small" onClick={onStop}>
          Back to the textures
        </TilesetsButton>
        <TilesetsButton
          size="small"
          tone={fault.sources ? "utility" : "action"}
          onClick={retry}
        >
          Try again
        </TilesetsButton>
      </div>
    );
  }

  return (
    <TerrainFrame
      title={plan.name}
      note={
        fault === undefined ? "Being built on this Mac" : "Nothing is saved yet"
      }
      art={upper.artType}
      lineage={
        <TerrainLineage
          upper={sources[0]}
          lower={sources[1]}
          result={`Atlas · ${total} tiles`}
          note={fault === undefined ? "building" : "not saved"}
        />
      }
      action={action}
      views={{ options: views, value: view, onChange: setView }}
      status={buildStatus(done, saving, fault)}
      zoom={{
        tileSize,
        scale,
        onScale: setScale,
        sizeAt: (next) =>
          view === "tiles"
            ? {
                width: columns * (Math.round(next * gridScale) + gridGap),
                height:
                  (total / columns) * (Math.round(next * gridScale) + gridGap),
              }
            : {
                width: groundSize.columns * next,
                height: groundSize.rows * next,
              },
      }}
      onClose={onStop}
      side={
        <>
          {fault !== undefined && (
            <TerrainPanel
              title="Build stopped"
              badge="Not saved"
              tone="warning"
            >
              <TerrainSection overline="What happened">
                <p role="alert">{fault.text}</p>
                <TerrainFacts facts={storageFacts(fault)} />
              </TerrainSection>
              <TerrainSection overline="What you still have">
                <TerrainFacts
                  facts={[
                    { label: "Tiles done", value: `${done} of ${total}` },
                  ]}
                />
              </TerrainSection>
            </TerrainPanel>
          )}
          <TerrainPanel title="Terrain" badge={badge}>
            <TerrainSection overline="Sources">
              {sources.map((item) => (
                <SourceRow
                  key={item.path}
                  {...item}
                  note={`${item.note} · ${size}`}
                />
              ))}
            </TerrainSection>
            {fault === undefined && (
              <TerrainSection overline="What happens next">
                <p>
                  All 512 joins are checked when the last tile is done. Then you
                  look at the sample ground and approve.
                </p>
                <TerrainFacts
                  facts={[
                    { label: "Tiles done", value: `${done} of ${total}` },
                    {
                      label: "Joins checked",
                      value: saving ? "Checking" : "Not yet",
                      tone: "muted",
                    },
                  ]}
                />
              </TerrainSection>
            )}
          </TerrainPanel>
        </>
      }
    >
      {view === "tiles" ? (
        <TileGrid tiles={tiles} cell={gridCell} busy={fault === undefined} />
      ) : (
        <BuiltGround key={view} shape={view} tiles={tiles} cell={cell} />
      )}
    </TerrainFrame>
  );
}
