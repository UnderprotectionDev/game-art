import { TERRAIN_TILES } from "@gameartcraft/contracts";
import type { TerrainOrigin, TerrainSources } from "@gameartcraft/contracts";
import { useEffect, useEffectEvent, useState } from "react";

import { TilesetsButton } from "../components/controls";
import type { SeenTerrain } from "../tileset-data";
import type { OpenedTerrainProps } from "./opened-terrain";
import { SourceRows } from "./source-rows";
import { olderText, savedShort } from "./source-text";
import type { SourceSide } from "./source-text";
import { terrainFault } from "./terrain-faults";
import type { TerrainFault } from "./terrain-faults";
import { TerrainFrame, TerrainLineage } from "./terrain-frame";
import { StageLabel } from "./terrain-ground";
import { textureFile } from "./terrain-models";
import { AtlasDock, AtlasPane, TerrainPanes } from "./terrain-panes";
import { TerrainFacts, TerrainPanel, TerrainSection } from "./terrain-parts";
import type { TerrainStore } from "./terrain-state";
import { useGroundZoom } from "./terrain-zoom";
import { TileGrid } from "./tile-grid";
import { useSourcePictures, useSourcesNow } from "./use-source-pictures";
import { useTerrainReview } from "./use-terrain-review";
import { useTileRun } from "./use-tile-run";

/** The files a rebuild uses, also when the list is read again meanwhile. */
export interface StartedRebuild {
  sources: TerrainSources;
  terrain: TerrainOrigin;
}

/** Why a rebuild ended, and how many tiles it had made. */
export interface StoppedRebuild {
  fault: TerrainFault;
  done: number;
}

export const compareViews = [
  ["before", "Before"],
  ["after", "After"],
  ["split", "Split"],
] as const;
export type CompareView = (typeof compareViews)[number][0];

/** The grid beside the old atlas, and on the whole stage. */
const grids = {
  split: { columns: 5, gap: 8, scale: 1 },
  after: { columns: 8, gap: 12, scale: 1.625 },
};

/** Draws the tiles from the files as they are now, next to the approved atlas.
 * Nothing is saved before the last one is done. */
export function RebuildingTerrain({
  store,
  seen,
  rebuild: { sources, terrain },
  onStop,
  onStopped,
  ...props
}: OpenedTerrainProps & {
  store: TerrainStore;
  seen: SeenTerrain;
  rebuild: StartedRebuild;
  onStop: () => void;
  onStopped: (why: StoppedRebuild) => void;
}) {
  const { orpc, projectId, entry } = props;
  const { atlas, resultId, sha256 } = seen;
  const read = { ...props, resultId };
  const now = useSourcesNow(read, terrain, useSourcePictures(read));
  const review = useTerrainReview(store, seen);
  const [view, setView] = useState<CompareView>("split");
  const { cell, zoom } = useGroundZoom(store, atlas.tile.width);
  const { tiles, saving, stay, error } = useTileRun({
    orpc,
    projectId,
    rebuiltId: resultId,
    sources,
    save: async () =>
      await orpc.tilesets.derive.call({
        input: {
          projectId,
          resultId,
          expectedSha256: sha256,
          step: { type: "rebuild", sources },
        },
      }),
  });
  const done = tiles.length;
  const giveUp = useEffectEvent((why: unknown) => {
    onStopped({
      fault: terrainFault(
        why,
        "The rebuild stopped. Your approved atlas was not changed. Try again."
      ),
      done,
    });
  });
  useEffect(() => {
    if (error !== null) {
      giveUp(error);
    }
  }, [error]);

  const lineage = (side: SourceSide) => {
    const { name, now: file } = terrain[side];
    return {
      name,
      note:
        file.state === "changed"
          ? `saved ${savedShort(file.savedAt)}`
          : textureFile(name),
      picture: now[side].picture,
    };
  };
  const progress = `${done} of ${TERRAIN_TILES}`;
  const split = view === "split";
  const grid = grids[split ? "split" : "after"];
  return (
    <TerrainFrame
      title={entry.name}
      note="Approved atlas, new one on the way"
      art={entry.artType}
      lineage={
        <TerrainLineage
          upper={lineage("upper")}
          lower={lineage("lower")}
          result="New atlas"
          note={`${progress} tiles`}
        />
      }
      action={
        <TilesetsButton size="small" disabledReason={stay} onClick={onStop}>
          Stop
        </TilesetsButton>
      }
      views={{ options: compareViews, value: view, onChange: setView }}
      status={{
        tone: "muted",
        title: saving
          ? "Checking the joins and saving"
          : `Rebuilding tile ${Math.min(TERRAIN_TILES, done + 1)} of ${TERRAIN_TILES}`,
        detail: "No request is sent",
        quiet: !saving,
      }}
      zoom={zoom}
      onClose={props.onClose}
      stay={stay}
      onEscape={() => {
        review.pick(null);
      }}
      dock={
        <AtlasDock
          atlas={atlas}
          review={review}
          note={olderText(terrain, (name) => name.toLowerCase())}
        />
      }
      side={
        <TerrainPanel title="Terrain" badge={saving ? "Saving" : "Rebuilding"}>
          <SourceRows
            fixed
            terrain={terrain}
            pictures={{ upper: now.upper.picture, lower: now.lower.picture }}
            note={({ now: file }) =>
              file.state === "changed"
                ? `saved ${savedShort(file.savedAt)}`
                : "unchanged"
            }
          />
          <TerrainSection overline={saving ? "Almost done" : "Safe to stop"}>
            <p>
              Nothing replaces your approved atlas until you approve the new
              one.
              {!saving && " Stopping removes the unfinished tiles."}
            </p>
            <TerrainFacts
              facts={[
                { label: "New tiles", value: progress },
                { label: "Approved atlas", value: "kept", tone: "success" },
              ]}
            />
          </TerrainSection>
        </TerrainPanel>
      }
    >
      <TerrainPanes key={view}>
        {view !== "after" && (
          <AtlasPane
            atlas={atlas}
            review={review}
            cell={cell}
            split={split}
            label={{ title: "Before", text: "approved atlas, still in use" }}
          />
        )}
        {view !== "before" && (
          <div className="terrain-pane">
            <TileGrid
              tiles={tiles}
              cell={Math.round(cell * grid.scale)}
              columns={grid.columns}
              gap={grid.gap}
              busy
            />
            <StageLabel title="After" text="new tiles so far" />
          </div>
        )}
      </TerrainPanes>
    </TerrainFrame>
  );
}
