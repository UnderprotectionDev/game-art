import { TERRAIN_TILES } from "@gameartcraft/contracts";
import type { TerrainOrigin } from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { TilesetsButton } from "../components/controls";
import { GroundView } from "../components/tile-art";
import { inspectTerrainOptions } from "../tileset-data";
import type { SeenTerrain } from "../tileset-data";
import type { OpenedTerrainProps } from "./opened-terrain";
import type { StartedRebuild, StoppedRebuild } from "./rebuilding-terrain";
import { SourceRows } from "./source-rows";
import {
  blockedBy,
  changedSides,
  changeStatus,
  fileNow,
  fileNowText,
  olderText,
  sourceNote,
} from "./source-text";
import { storageFacts } from "./terrain-faults";
import { TerrainFrame, TerrainLineage } from "./terrain-frame";
import { firstSeed, groundSize, terrainGround } from "./terrain-layout";
import { isOutOfDate, sourcesNow, textureFile } from "./terrain-models";
import type { ApprovedTerrain, TerrainEntry } from "./terrain-models";
import {
  AtlasDock,
  AtlasPane,
  TerrainPanes,
  TexturePane,
} from "./terrain-panes";
import { TerrainFacts, TerrainPanel, TerrainSection } from "./terrain-parts";
import type { TerrainStore } from "./terrain-state";
import { useGroundZoom } from "./terrain-zoom";
import { useSourcePictures, useSourcesNow } from "./use-source-pictures";
import { useTerrainReview } from "./use-terrain-review";

const views = [
  ["inAtlas", "In atlas"],
  ["now", "File now"],
  ["split", "Split"],
] as const;
type StaleView = (typeof views)[number][0];

/** The part of the first sample ground where the path turns. */
const thumbLayout = terrainGround(
  "path",
  firstSeed,
  groundSize.columns,
  groundSize.rows
)
  .slice(1, 4)
  .map((row) => row.slice(10, 13));

function OtherTerrain({
  orpc,
  projectId,
  active,
  other: { name, head, revision },
}: Pick<OpenedTerrainProps, "orpc" | "projectId" | "active"> & {
  other: TerrainEntry;
}) {
  const resultId = revision?.result.resultId ?? head?.resultId;
  const terrain = revision?.terrain ?? head?.terrain;
  const { data } = useQuery({
    ...inspectTerrainOptions(orpc.tilesets, projectId, resultId ?? ""),
    enabled: active && resultId !== undefined,
  });
  if (terrain === undefined) {
    return null;
  }
  const { upper, lower } = terrain;
  const old = isOutOfDate(terrain);
  return (
    <li className="terrain-other">
      <span className="terrain-other-ground">
        {data && (
          <GroundView atlas={data.atlas} layout={thumbLayout} cell={32} />
        )}
      </span>
      <p>
        <strong title={name}>{name}</strong>
        <span>{`${upper.name} + ${lower.name}`.toLowerCase()}</span>
      </p>
      <span data-tone={old ? "warning" : "success"}>
        {old ? "Out of date" : "Up to date"}
      </span>
    </li>
  );
}

function StoppedPanel({
  terrain,
  stopped: { fault, done },
}: {
  terrain: TerrainOrigin;
  stopped: StoppedRebuild;
}) {
  return (
    <TerrainPanel title="Rebuild stopped" badge="Not saved" tone="warning">
      <TerrainSection overline="What happened">
        <p role="alert">{fault.text}</p>
        <TerrainFacts facts={storageFacts(fault)} />
      </TerrainSection>
      <TerrainSection overline="What you still have">
        <TerrainFacts
          facts={[
            { label: "Approved atlas", value: "unchanged", tone: "success" },
            ...changedSides(terrain).map((side) => {
              const { value, tone } = fileNow(terrain[side]);
              return {
                label: textureFile(terrain[side].name),
                value,
                tone: tone === "danger" ? tone : ("text" as const),
              };
            }),
            {
              label: "New tiles",
              value: done === 0 ? "none" : "removed",
              tone: "muted",
            },
          ]}
        />
      </TerrainSection>
    </TerrainPanel>
  );
}

/** An approved atlas whose textures changed since. It stays as it is until the
 * user starts a rebuild and approves what comes out. */
export function StaleTerrain({
  store,
  revision,
  seen,
  stopped,
  onRebuild,
  ...props
}: OpenedTerrainProps & {
  store: TerrainStore;
  revision: ApprovedTerrain;
  seen: SeenTerrain;
  /** The rebuild that ended without a new atlas. */
  stopped?: StoppedRebuild;
  onRebuild: (rebuild: StartedRebuild) => void;
}) {
  const { entry, terrains, onClose, onSend } = props;
  const { terrain } = revision;
  const { atlas } = seen;
  const read = { ...props, resultId: seen.resultId };
  const inAtlas = useSourcePictures(read);
  const now = useSourcesNow(read, terrain, inAtlas);
  const review = useTerrainReview(store, seen);
  const [view, setView] = useState<StaleView>(
    stopped === undefined ? "split" : "inAtlas"
  );
  const { cell, zoom } = useGroundZoom(store, atlas.tile.width);
  const split = view === "split";
  const changed = changedSides(terrain);
  const sources = sourcesNow(terrain);
  const blocked = blockedBy(terrain);
  const older = olderText(terrain, textureFile);
  const lineage = (side: "upper" | "lower") => {
    const { name, now: file } = terrain[side];
    return {
      name,
      note: `${file.state === "same" ? "" : "older "}${textureFile(name)}`,
      picture: inAtlas[side],
    };
  };
  const others = terrains.filter(({ id }) => id !== entry.id);
  return (
    <TerrainFrame
      title={entry.name}
      note="Approved atlas, out of date"
      art={entry.artType}
      lineage={
        <TerrainLineage
          upper={lineage("upper")}
          lower={lineage("lower")}
          result={`Atlas · ${TERRAIN_TILES} tiles`}
          note="approved"
        />
      }
      action={
        <>
          {/* A source that is gone stops a rebuild, not a delivery. */}
          {changed.every((side) => terrain[side].now.state === "unusable") && (
            <TilesetsButton size="small" onClick={onSend}>
              Send to Godot
            </TilesetsButton>
          )}
          <TilesetsButton
            size="small"
            tone="action"
            disabledReason={blocked}
            onClick={() => {
              if (sources !== undefined) {
                onRebuild({ sources, terrain });
              }
            }}
          >
            {stopped === undefined ? "Rebuild atlas" : "Try again"}
          </TilesetsButton>
        </>
      }
      views={{ options: views, value: view, onChange: setView }}
      status={
        stopped === undefined
          ? changeStatus(terrain, "after this atlas was made")
          : {
              tone: "warning",
              title:
                stopped.done === TERRAIN_TILES
                  ? "The new atlas couldn't be saved"
                  : `New tile ${stopped.done + 1} couldn't be made`,
              detail: stopped.fault.detail,
            }
      }
      zoom={zoom}
      onClose={onClose}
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
        <>
          {stopped && <StoppedPanel terrain={terrain} stopped={stopped} />}
          {(stopped === undefined || stopped.fault.sources) && (
            <TerrainPanel title="Terrain" badge="Out of date" tone="warning">
              <SourceRows
                terrain={terrain}
                pictures={{
                  upper: now.upper.picture,
                  lower: now.lower.picture,
                }}
                note={(source) => sourceNote(source, "unchanged")}
              />
              {blocked === undefined ? (
                <TerrainSection overline="What a rebuild does">
                  <p>
                    Makes {TERRAIN_TILES} new tiles from the files as they are
                    now. This atlas stays until you approve the new one.
                  </p>
                </TerrainSection>
              ) : (
                <TerrainSection overline="Before you can rebuild">
                  <p>{blocked}</p>
                </TerrainSection>
              )}
            </TerrainPanel>
          )}
          {stopped === undefined && others.length > 0 && (
            <TerrainPanel title="Other terrain">
              <TerrainSection>
                <ul className="terrain-others">
                  {others.map((other) => (
                    <OtherTerrain key={other.id} {...props} other={other} />
                  ))}
                </ul>
              </TerrainSection>
            </TerrainPanel>
          )}
        </>
      }
    >
      <TerrainPanes key={view}>
        {view !== "now" && (
          <AtlasPane
            atlas={atlas}
            review={review}
            cell={cell}
            split={split}
            label={{
              title: "In atlas",
              text:
                stopped === undefined
                  ? `made with ${changed.length === 1 ? "the " : ""}${older}`
                  : "your approved tiles, unchanged",
            }}
          />
        )}
        {view !== "inAtlas" && (
          <div className="terrain-files">
            {changed.map((side) => {
              const { picture, failed } = now[side];
              const file = textureFile(terrain[side].name);
              return (
                <TexturePane
                  key={side}
                  picture={picture}
                  missing={
                    failed ? `${file} can't be shown.` : `Reading ${file}…`
                  }
                  cell={cell}
                  split={split}
                  label={{
                    title: "File now",
                    text: fileNowText(terrain[side]),
                    tone: "warning",
                  }}
                />
              );
            })}
          </div>
        )}
      </TerrainPanes>
    </TerrainFrame>
  );
}
