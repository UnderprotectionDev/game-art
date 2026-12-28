import { TERRAIN_TILES } from "@gameartcraft/contracts";
import { useSelector } from "@tanstack/react-store";

import { TilesetsButton } from "../components/controls";
import { SentTerrain } from "../sent-tilesets";
import type { SeenTerrain } from "../tileset-data";
import { useTilesetSteps } from "../use-tileset-steps";
import type { OpenedTerrainProps } from "./opened-terrain";
import { SourceRows } from "./source-rows";
import { changeStatus, rebuiltNote } from "./source-text";
import type { SourceSide } from "./source-text";
import { TerrainFrame, TerrainLineage } from "./terrain-frame";
import { isOutOfDate, sourcesNow, textureFile } from "./terrain-models";
import type { ApprovedTerrain, NewTerrainAtlas } from "./terrain-models";
import { AtlasDock, AtlasPane, TerrainPanes } from "./terrain-panes";
import {
  SeedRow,
  TerrainFacts,
  TerrainPanel,
  TerrainSection,
} from "./terrain-parts";
import { compareViews } from "./terrain-state";
import type { TerrainStore } from "./terrain-state";
import { useGroundZoom } from "./terrain-zoom";
import { useSourcePictures } from "./use-source-pictures";
import { useTerrainReview } from "./use-terrain-review";

/** A rebuilt atlas next to the approved one it would replace. */
export function RebuiltTerrain({
  store,
  head,
  revision,
  seen,
  before,
  beforeFailed,
  busy,
  ...props
}: OpenedTerrainProps & {
  store: TerrainStore;
  head: NewTerrainAtlas;
  revision: ApprovedTerrain;
  seen: SeenTerrain;
  /** The approved atlas, once it is read. */
  before?: SeenTerrain;
  beforeFailed: boolean;
  /** A newer result is still being read. */
  busy: boolean;
}) {
  const { orpc, projectId, entry, changeSetAside, onClose } = props;
  const { terrain } = head;
  const { terrain: approved } = revision;
  const { upper, lower } = terrain;
  const steps = useTilesetSteps(orpc, projectId);
  const pictures = useSourcePictures({ ...props, resultId: head.resultId });
  const review = useTerrainReview(store, seen);
  const view = useSelector(store, (state) => state.compareView);
  const setView = store.actions.setCompareView;
  const { cell, zoom } = useGroundZoom(store, seen.atlas.tile.width);
  const split = view === "split";
  const { sideBySide, stacked } = seen.detail.joins;
  const total = sideBySide.total + stacked.total;
  const changedAgain = isOutOfDate(terrain);
  const sources = sourcesNow(terrain);
  const error = steps.errorOf(seen.resultId);
  const note = (side: SourceSide) => rebuiltNote(terrain[side], approved[side]);
  const lineage = (side: SourceSide) => {
    const text = note(side);
    return {
      name: terrain[side].name,
      note: text === "unchanged" ? textureFile(terrain[side].name) : text,
      picture: pictures[side],
    };
  };
  const step = (action: string) => {
    const pending = steps.pending?.action === action;
    const waiting = !pending && (steps.pending !== undefined || busy);
    let disabledReason = waiting
      ? "Wait for the current step to finish."
      : undefined;
    if (action === "approve" && changedAgain) {
      disabledReason = "Rebuild the atlas again before approving.";
    }
    return { pending, disabledReason };
  };
  const showsOld = view === "before" && before !== undefined;
  return (
    <TerrainFrame
      title={entry.name}
      note="Rebuilt atlas, not approved yet"
      art={entry.artType}
      lineage={
        <TerrainLineage
          upper={lineage("upper")}
          lower={lineage("lower")}
          result={`New atlas · ${TERRAIN_TILES} tiles`}
          note="not approved"
        />
      }
      action={
        <TilesetsButton
          size="small"
          tone="action"
          {...step("approve")}
          onClick={() => {
            steps.approve(seen, { acceptFaults: false });
          }}
        >
          Approve atlas
        </TilesetsButton>
      }
      views={{ options: compareViews, value: view, onChange: setView }}
      status={
        changedAgain
          ? changeStatus(terrain, "again after this rebuild")
          : {
              tone: "review",
              title: "Rebuilt. Look before you approve",
              detail: "Joins match · repetition is yours to judge",
            }
      }
      zoom={zoom}
      onClose={onClose}
      onEscape={() => {
        review.pick(null);
      }}
      dock={
        <AtlasDock
          atlas={showsOld ? before.atlas : seen.atlas}
          review={review}
          note={showsOld ? "old atlas" : "new atlas"}
        />
      }
      side={
        <>
          {error !== undefined && (
            <p role="alert" className="terrain-alert">
              {error}
            </p>
          )}
          <TerrainPanel title="Terrain" badge="Needs your look" tone="review">
            <SourceRows
              terrain={terrain}
              pictures={pictures}
              note={(_source, side) => note(side)}
            />
            <TerrainSection overline="Checked for you">
              <TerrainFacts
                facts={[
                  {
                    label: "Joins that match",
                    value: `${total} of ${total}`,
                    tone: "success",
                  },
                ]}
              />
            </TerrainSection>
            <TerrainSection overline="Yours to judge">
              <p>
                Look for marks that keep coming back, and for{" "}
                {upper.name.toLowerCase()} that no longer sits well on the{" "}
                {lower.name.toLowerCase()}. Shuffle to see other ground.
              </p>
              <SeedRow
                seed={review.seed}
                onSeed={(seed) => {
                  review.setSeed(seed);
                }}
              />
            </TerrainSection>
            <TerrainSection>
              <div className="terrain-row">
                <TilesetsButton
                  size="small"
                  {...step("discard")}
                  onClick={() => {
                    changeSetAside([seen.resultId], true);
                  }}
                >
                  Discard new atlas
                </TilesetsButton>
                {changedAgain && sources !== undefined && (
                  <TilesetsButton
                    size="small"
                    {...step("rebuild")}
                    onClick={() => {
                      steps.derive("rebuild", seen, {
                        type: "rebuild",
                        sources,
                      });
                    }}
                  >
                    Rebuild again
                  </TilesetsButton>
                )}
              </div>
            </TerrainSection>
          </TerrainPanel>
          <SentTerrain {...props} revision={revision} approving />
        </>
      }
    >
      <TerrainPanes key={view} linked>
        {view !== "after" &&
          (before === undefined ? (
            <div className="terrain-pane">
              <p className="terrain-pane-note">
                {beforeFailed
                  ? "The approved atlas can't be shown. You can still look at the new one."
                  : "Reading the approved atlas…"}
              </p>
            </div>
          ) : (
            <AtlasPane
              atlas={before.atlas}
              review={review}
              cell={cell}
              split={split}
              label={{ title: "Before", text: "approved atlas" }}
            />
          ))}
        {view !== "before" && (
          <AtlasPane
            atlas={seen.atlas}
            review={review}
            cell={cell}
            split={split}
            label={{ title: "After", text: "new atlas · same ground" }}
          />
        )}
      </TerrainPanes>
    </TerrainFrame>
  );
}
