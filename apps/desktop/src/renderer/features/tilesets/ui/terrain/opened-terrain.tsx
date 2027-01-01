import { TERRAIN_TILES } from "@gameartcraft/contracts";
import type { TerrainOrigin } from "@gameartcraft/contracts";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import { useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";

import { shortId } from "../../../editor/ui/workspace/editor-env";
import exampleOverhang from "../../assets/example-overhang.png";
import { TilesetsButton } from "../components/controls";
import { CheckList } from "../components/inspector-parts";
import { PictureView } from "../components/tile-art";
import { ApproveTileset } from "../forms/approve-tileset";
import { SentTerrain } from "../sent-tilesets";
import { inspectTerrainOptions, tilesetErrorMessage } from "../tileset-data";
import type { SeenTerrain } from "../tileset-data";
import { breaksText, counted, sizeText } from "../tileset-text";
import type {
  TilesetEditing,
  TilesetsWorkspaceProps,
} from "../tilesets-workspace";
import { useTilesetSteps } from "../use-tileset-steps";
import { JoinBoard } from "./join-board";
import { RebuildingTerrain } from "./rebuilding-terrain";
import type { StartedRebuild, StoppedRebuild } from "./rebuilding-terrain";
import { RebuiltTerrain } from "./rebuilt-terrain";
import { SourceRows } from "./source-rows";
import { sourceNote } from "./source-text";
import { StaleTerrain } from "./stale-terrain";
import { TerrainFrame, TerrainLineage } from "./terrain-frame";
import type { TerrainStatus, TerrainTone } from "./terrain-frame";
import {
  JoinCloseUp,
  OnlyBroken,
  TerrainDock,
  TerrainGround,
} from "./terrain-ground";
import { countBroken } from "./terrain-joins";
import { isOutOfDate, sourcesNow, textureFile } from "./terrain-models";
import type { TerrainEntry } from "./terrain-models";
import {
  ResetSeed,
  SampleLayout,
  TerrainFacts,
  TerrainPanel,
  TerrainSection,
} from "./terrain-parts";
import type { TerrainFact } from "./terrain-parts";
import { useTerrainStore } from "./terrain-state";
import type { TerrainStore } from "./terrain-state";
import { useGroundZoom } from "./terrain-zoom";
import { useSourcePictures } from "./use-source-pictures";
import { groundMarks, useTerrainReview } from "./use-terrain-review";
import type { TerrainReview } from "./use-terrain-review";

export interface OpenedTerrainProps {
  orpc: TilesetsWorkspaceProps["orpc"];
  projectId: string;
  entry: TerrainEntry;
  /** Every saved terrain, this one included. */
  terrains: readonly TerrainEntry[];
  active: boolean;
  changeSetAside: TilesetsWorkspaceProps["changeSetAside"];
  /** Back to the list and the form. */
  onClose: () => void;
  onEdit: (editing: TilesetEditing) => void;
  /** Opens the Godot delivery of the approved atlas. */
  onSend: () => void;
  /** Starts a platform in the form. Without it the button goes to the form. */
  onMakePlatform?: () => void;
}

const views = [
  ["path", "Path"],
  ["island", "Island"],
  ["joins", "All joins"],
] as const;

type Shown = NonNullable<TerrainEntry["head"]> & { approved: false };
interface Approved {
  resultId: string;
  terrain: TerrainOrigin;
  approved: true;
  number: number;
}

/** The result on screen: the newer atlas, else the approved one. */
function shownResult({
  head,
  revision,
}: TerrainEntry): Shown | Approved | undefined {
  if (head !== undefined) {
    return { ...head, approved: false };
  }
  return (
    revision && {
      resultId: revision.result.resultId,
      terrain: revision.terrain,
      number: revision.number,
      approved: true,
    }
  );
}

type Steps = ReturnType<typeof useTilesetSteps>;

/** The local steps this screen starts, one at a time. */
function useActions(
  props: OpenedTerrainProps,
  steps: Steps,
  shown: Shown | Approved,
  seen: SeenTerrain,
  busy: boolean
) {
  const { entry, onEdit, changeSetAside } = props;
  const wait =
    steps.pending !== undefined || busy
      ? "Wait for the current step to finish."
      : undefined;
  const button = (action: string, handleClick: () => void) => {
    const pending = steps.pending?.action === action;
    return {
      pending,
      disabledReason: pending ? undefined : wait,
      onClick: handleClick,
    };
  };
  const now = sourcesNow(shown.terrain);
  const edited = !shown.approved && shown.madeBy === "editor";
  let blocked: string | undefined;
  if (now === undefined) {
    blocked = "A texture can't be used now. Check the sources.";
  } else if (!isOutOfDate(shown.terrain) && !edited) {
    blocked = "Both textures are the same as in this atlas.";
  }
  const again = button("rebuild", () => {
    if (now !== undefined) {
      steps.derive("rebuild", seen, { type: "rebuild", sources: now });
    }
  });
  return {
    error: steps.errorOf(seen.resultId),
    match: (edge: {
      tile: number;
      side: "top" | "right" | "bottom" | "left";
    }) =>
      button("match", () => {
        steps.derive("match", seen, {
          type: "matchEdge",
          tile: edge.tile,
          side: edge.side,
        });
      }),
    edit: button("edit", () => {
      steps.openInEditor(seen, false, (input) => {
        onEdit({
          input,
          hd: entry.artType === "hd",
          checkLabel: "Check this atlas",
          origin: {
            breadcrumb: `Tilesets › ${entry.name}`,
            title: `Edit ${entry.name}`,
            subtitle: "Terrain atlas",
            inputLabel: shown.approved ? `R${shown.number}` : "New atlas",
          },
        });
      });
    }),
    again: { ...again, disabledReason: blocked ?? again.disabledReason },
    /** Setting a result aside brings back the one it was made from. */
    undo:
      shown.approved || shown.inputResultId === undefined
        ? undefined
        : button("undo", () => {
            changeSetAside([seen.resultId], true);
          }),
  };
}
type Actions = ReturnType<typeof useActions>;

/** The short state of the whole atlas. */
function atlasState(
  shown: Shown | Approved,
  brokenTiles: number
): { badge: string; tone: TerrainTone } {
  if (brokenTiles > 0) {
    return { badge: breaksText(brokenTiles, "tile"), tone: "danger" };
  }
  return shown.approved
    ? { badge: "Up to date", tone: "success" }
    : { badge: "Needs your look", tone: "review" };
}

const placeText = (place: number, count: number) =>
  count === 0 ? "not on this ground" : `place ${place + 1} of ${count}`;

function reviewStatus(
  shown: Shown | Approved,
  { joins }: SeenTerrain["detail"],
  review: TerrainReview,
  showsJoins: boolean
): TerrainStatus {
  const { edges, broken, ground, board } = review;
  const tiles = new Set(edges.map(({ tile }) => tile)).size;
  if (tiles > 0) {
    const title =
      tiles === 1
        ? "1 tile doesn't meet its neighbor"
        : `${tiles} tiles don't meet their neighbors`;
    if (showsJoins) {
      return {
        tone: "danger",
        title,
        detail:
          board.joinIndex === -1
            ? counted(board.broken.length, "broken join")
            : `broken join ${board.joinIndex + 1} of ${board.broken.length}`,
        walk: { onStep: review.walkJoins },
      };
    }
    const total = joins.sideBySide.total + joins.stacked.total;
    let at = "none on this ground";
    if (ground.brokenPlace !== -1) {
      at = placeText(ground.brokenPlace, broken.length);
    } else if (broken.length > 0) {
      at = `${countBroken(broken)} on this ground`;
    }
    return {
      tone: "danger",
      title,
      detail: `${board.broken.length} of ${total} joins · ${at}`,
      walk: {
        onStep: review.walk,
        ...(broken.length === 0 && {
          disabledReason:
            "This ground has no broken join. Shuffle for another.",
        }),
      },
    };
  }
  const title = "Every join matches. Take a look";
  const tone = "review";
  if (ground.tile !== undefined && !showsJoins) {
    const place = placeText(ground.place, ground.spots.length);
    return {
      tone,
      title,
      detail: `tile ${ground.tile}${ground.matched ? " changed" : ""} · ${place}`,
    };
  }
  if (shown.approved) {
    return {
      tone: "success",
      title: "Every join matches",
      detail: `R${shown.number} is approved`,
    };
  }
  return { tone, title, detail: "repetition is yours to judge" };
}

const groundNames = { path: "Path", island: "Island" };

function groundLabel({ shape, broken, ground }: TerrainReview) {
  const { tile, spots } = ground;
  return tile === undefined
    ? undefined
    : {
        title: groundNames[shape],
        text:
          ground.edge === undefined
            ? `Sample layout · tile ${tile} is in ${counted(spots.length, "place")}`
            : `Sample layout · ${counted(countBroken(broken), "broken join")} on this ground`,
      };
}

function TilePanel({
  seen,
  review: { ground },
  actions,
}: {
  seen: SeenTerrain;
  review: TerrainReview;
  actions: Actions;
}) {
  const { tile, edge, matched, closeUp } = ground;
  if (tile === undefined || closeUp === undefined) {
    return null;
  }
  const { width } = seen.atlas.tile;
  const facts: TerrainFact[] = [
    {
      label: "Pixels that differ",
      value: `${closeUp.pixels} of ${width}`,
      tone: closeUp.pixels > 0 ? "danger" : "success",
    },
    matched
      ? {
          label: "Pixels changed in the tile",
          value: `${matched.pixels} of ${width * width}`,
        }
      : {
          label: "Shown here",
          value: placeText(ground.place, ground.spots.length),
        },
  ];
  const badge = edge ? `${edge.side} edge` : matched && "edge matched";
  return (
    <TerrainPanel
      title={`Tile ${tile}`}
      badge={badge}
      tone={edge ? "danger" : "success"}
    >
      <TerrainSection>
        <JoinCloseUp atlas={seen.atlas} join={closeUp} />
        <TerrainFacts facts={facts} />
        <div className="terrain-row">
          {edge && (
            <TilesetsButton size="small" {...actions.match(edge)}>
              Match this edge
            </TilesetsButton>
          )}
          {matched && actions.undo ? (
            <TilesetsButton size="small" {...actions.undo}>
              Undo
            </TilesetsButton>
          ) : (
            <TilesetsButton size="small" {...actions.edit}>
              Open in Editor
            </TilesetsButton>
          )}
        </div>
      </TerrainSection>
    </TerrainPanel>
  );
}

function JoinPanels({
  names,
  seen,
  review,
  actions,
  state,
  onMakePlatform,
}: {
  names: { upper: string; lower: string };
  seen: SeenTerrain;
  review: TerrainReview;
  actions: Actions;
  state: { badge: string; tone: TerrainTone };
  onMakePlatform: () => void;
}) {
  const { join, edge } = review.board;
  const { sideBySide, stacked } = seen.detail.joins;
  const count = (
    label: string,
    { total, breaks }: typeof sideBySide
  ): TerrainFact => ({
    label,
    value: `${total - breaks.length} of ${total}`,
    tone: breaks.length > 0 ? "danger" : "success",
  });
  return (
    <>
      <TerrainPanel title="All joins" {...state}>
        <TerrainSection overline="Checked for you">
          <TerrainFacts
            facts={[
              count("Side by side", sideBySide),
              count("Stacked", stacked),
            ]}
          />
        </TerrainSection>
        {join && (
          <TerrainSection overline="Selected join">
            <TerrainFacts
              facts={[
                { label: "Tiles", value: `${join.first} and ${join.second}` },
                {
                  label: "Pixels that differ",
                  value: `${join.pixels} of ${seen.atlas.tile.width}`,
                  tone: join.pixels > 0 ? "danger" : "success",
                },
              ]}
            />
            <div className="terrain-row">
              {edge && (
                <TilesetsButton size="small" {...actions.match(edge)}>
                  Match this edge
                </TilesetsButton>
              )}
              <TilesetsButton
                size="small"
                onClick={() => {
                  review.showOnGround();
                }}
              >
                Show on ground
              </TilesetsButton>
            </div>
          </TerrainSection>
        )}
      </TerrainPanel>
      <TerrainPanel title="Open sky" badge="Not in this set">
        <TerrainSection>
          <p>
            {names.upper} and {names.lower.toLowerCase()} fill every tile, so
            there is no tile that ends in empty space. For ledges over sky, make
            a Platform.
          </p>
          <PictureView
            picture={{
              src: exampleOverhang,
              width: 448,
              height: 320,
              scale: 0.6831,
              y: -48,
            }}
            width={306}
            height={110}
            className="terrain-sky"
          />
          <div className="terrain-row">
            <TilesetsButton size="small" onClick={onMakePlatform}>
              Make a Platform
            </TilesetsButton>
          </div>
        </TerrainSection>
      </TerrainPanel>
    </>
  );
}

const undoLabels: Partial<Record<Shown["madeBy"], string>> = {
  matchEdge: "Undo the matched edge",
  editor: "Undo the edits",
  rebuild: "Discard new atlas",
};

function ReviewSide({
  shown,
  seen,
  review,
  actions,
  sources,
  state,
}: {
  shown: Shown | Approved;
  seen: SeenTerrain;
  review: TerrainReview;
  actions: Actions;
  sources: ReactNode;
  state: { badge: string; tone: TerrainTone };
}) {
  const { ground, seed, setSeed } = review;
  const { upper, lower } = shown.terrain;
  const { sideBySide, stacked } = seen.detail.joins;
  const total = sideBySide.total + stacked.total;
  // The tile panel has its own way back for a matched edge.
  const undoLabel =
    shown.approved || ground.matched ? undefined : undoLabels[shown.madeBy];
  const undo = undoLabel !== undefined && actions.undo && (
    <div className="terrain-row">
      <TilesetsButton size="small" {...actions.undo}>
        {undoLabel}
      </TilesetsButton>
    </div>
  );
  const canPrepare =
    actions.again.disabledReason === undefined || actions.again.pending;
  return (
    <>
      <TerrainPanel title="Terrain" {...state}>
        {sources}
        {ground.tile === undefined && review.edges.length === 0 ? (
          <>
            <TerrainSection overline="Checked for you">
              <TerrainFacts
                facts={[
                  {
                    label: "Tiles in the set",
                    value: `${TERRAIN_TILES} of ${TERRAIN_TILES}`,
                    tone: "success",
                  },
                  {
                    label: "Joins that match",
                    value: `${total} of ${total}`,
                    tone: "success",
                  },
                ]}
              />
            </TerrainSection>
            {!shown.approved && (
              <TerrainSection overline="Yours to judge">
                <CheckList
                  checks={[
                    {
                      label: "Repetition",
                      state: "look",
                      note: "Do the same marks line up in rows?",
                    },
                    {
                      label: "Edge",
                      state: "look",
                      note: `Does the ${upper.name.toLowerCase()} look like it lies on the ${lower.name.toLowerCase()}?`,
                    },
                  ]}
                />
              </TerrainSection>
            )}
            {(undo !== false && undo !== undefined) || canPrepare ? (
              <TerrainSection>
                {undo}
                {canPrepare && (
                  <div className="terrain-row">
                    <TilesetsButton size="small" {...actions.again}>
                      Prepare again
                    </TilesetsButton>
                  </div>
                )}
              </TerrainSection>
            ) : null}
          </>
        ) : (
          <>
            <SampleLayout seed={seed} onSeed={setSeed} />
            <TerrainSection>
              <div className="terrain-row">
                <ResetSeed seed={seed} onSeed={setSeed} />
                <TilesetsButton size="small" {...actions.again}>
                  Prepare again
                </TilesetsButton>
              </div>
              {undo}
            </TerrainSection>
          </>
        )}
      </TerrainPanel>
      <TilePanel seen={seen} review={review} actions={actions} />
    </>
  );
}

/** The board of joins next to the ground, at the same zoom. */
const boardSize = (cell: number) => ({
  width: 16 * 0.875 * cell + 154,
  height: 0,
});

const resultNote = ({ approved }: Shown | Approved) =>
  approved
    ? "Approved atlas, up to date"
    : `${TERRAIN_TILES} tiles, not approved yet`;

function HeaderAction({
  shown,
  breaks,
  approving,
  waiting,
  actions,
  onApprove,
  onSend,
  send,
}: {
  shown: Shown | Approved;
  breaks: number;
  approving: boolean;
  waiting: boolean;
  actions: Actions;
  onApprove: () => void;
  onSend: () => void;
  /** The next step once the atlas is approved. */
  send: RefObject<HTMLButtonElement | null>;
}) {
  let reason =
    !approving && waiting ? "Wait for the current step to finish." : undefined;
  if (isOutOfDate(shown.terrain)) {
    reason = "Prepare the atlas again before approving.";
  }
  return shown.approved ? (
    <>
      <TilesetsButton size="small" {...actions.edit}>
        Open in Editor
      </TilesetsButton>
      <TilesetsButton ref={send} size="small" tone="action" onClick={onSend}>
        Deliver to Godot…
      </TilesetsButton>
    </>
  ) : (
    <TilesetsButton
      size="small"
      tone={breaks > 0 ? "utility" : "action"}
      pending={approving}
      disabledReason={reason}
      onClick={onApprove}
    >
      {breaks > 0
        ? `Approve with ${counted(breaks, "break")}`
        : "Approve atlas"}
    </TilesetsButton>
  );
}

interface ReviewProps {
  seen: SeenTerrain;
  review: TerrainReview;
  showsJoins: boolean;
}

function ReviewDock({
  seen: { atlas },
  review: { edges, ground, board, pickInDock, pickJoin },
  showsJoins,
}: ReviewProps) {
  const [onlyBroken, setOnlyBroken] = useState(false);
  const pickInJoins = (tile: number) => {
    const join = board.broken.find(
      ({ first, second }) => first === tile || second === tile
    );
    if (join !== undefined) {
      pickJoin(join);
    }
  };
  return (
    <div className="terrain-dock">
      <TerrainDock
        atlas={atlas}
        edges={edges}
        tile={
          showsJoins ? (board.edge?.tile ?? board.join?.first) : ground.pinned
        }
        note={`${TERRAIN_TILES} tiles`}
        onlyBroken={onlyBroken && edges.length > 0}
        onSelect={showsJoins ? pickInJoins : pickInDock}
      />
      {edges.length > 0 && (
        <OnlyBroken value={onlyBroken} onChange={setOnlyBroken} />
      )}
    </div>
  );
}

function ReviewStage({
  seen: { atlas, detail },
  review,
  cell,
  showsJoins,
}: ReviewProps & { cell: number }) {
  const { shape, layout, edges, ground, board, pick, pickJoin } = review;
  return showsJoins ? (
    <JoinBoard
      atlas={atlas}
      joins={detail.joins}
      edges={edges}
      broken={board.broken}
      cell={cell}
      selected={board.join}
      onSelect={pickJoin}
    />
  ) : (
    <TerrainGround
      key={shape}
      atlas={atlas}
      layout={layout}
      cell={cell}
      marks={groundMarks(review)}
      spot={ground.spot}
      label={groundLabel(review)}
      onSelect={pick}
    />
  );
}

function ReadTerrain({
  store,
  shown,
  seen,
  busy,
  ...props
}: OpenedTerrainProps & {
  store: TerrainStore;
  shown: Shown | Approved;
  seen: SeenTerrain;
  /** A newer result is still being read. */
  busy: boolean;
}) {
  const { orpc, projectId, entry, onClose } = props;
  const { atlas, detail } = seen;
  const tileSize = atlas.tile.width;
  const steps = useTilesetSteps(orpc, projectId);
  const actions = useActions(props, steps, shown, seen, busy);
  const review = useTerrainReview(store, seen);
  const pictures = useSourcePictures({
    ...props,
    resultId: shown.resultId,
  });
  const { data: project } = useQuery(orpc.projects.current.queryOptions());
  const { cell, zoom } = useGroundZoom(store, tileSize);
  const showsJoins = useSelector(store, (state) => state.showsJoins);
  const [naming, setNaming] = useState(false);
  const send = useRef<HTMLButtonElement>(null);
  const { shape, edges, board } = review;
  const { upper, lower } = shown.terrain;
  const state = atlasState(shown, new Set(edges.map(({ tile }) => tile)).size);

  const approve = (name?: string) => {
    steps.approve(
      seen,
      {
        ...(name !== undefined && { name }),
        acceptFaults: board.broken.length > 0,
      },
      () => {
        setNaming(false);
      }
    );
  };
  const askApproval = () => {
    steps.reset();
    if (entry.revision === undefined) {
      setNaming(true);
    } else {
      approve();
    }
  };
  const approving = steps.pending?.action === "approve";
  const error = naming ? undefined : actions.error;
  return (
    <>
      <TerrainFrame
        title={entry.name}
        note={resultNote(shown)}
        art={entry.artType}
        lineage={
          <TerrainLineage
            upper={{
              name: upper.name,
              note: textureFile(upper.name),
              picture: pictures.upper,
            }}
            lower={{
              name: lower.name,
              note: textureFile(lower.name),
              picture: pictures.lower,
            }}
            result={`Atlas · ${TERRAIN_TILES} tiles`}
            note={shown.approved ? "approved" : "not approved"}
          />
        }
        action={
          <HeaderAction
            shown={shown}
            breaks={edges.length}
            approving={approving}
            waiting={steps.pending !== undefined || busy}
            actions={actions}
            onApprove={askApproval}
            onSend={props.onSend}
            send={send}
          />
        }
        views={{
          options: views,
          value: showsJoins ? "joins" : shape,
          onChange: store.actions.show,
        }}
        status={reviewStatus(shown, detail, review, showsJoins)}
        zoom={showsJoins ? { ...zoom, sizeAt: boardSize } : zoom}
        onClose={onClose}
        onEscape={() => {
          if (!showsJoins) {
            review.pick(null);
          }
        }}
        dock={
          <ReviewDock seen={seen} review={review} showsJoins={showsJoins} />
        }
        side={
          <>
            {error !== undefined && (
              <p role="alert" className="terrain-alert">
                {error}
              </p>
            )}
            {showsJoins ? (
              <JoinPanels
                names={{ upper: upper.name, lower: lower.name }}
                seen={seen}
                review={review}
                actions={actions}
                state={state}
                onMakePlatform={props.onMakePlatform ?? onClose}
              />
            ) : (
              <ReviewSide
                shown={shown}
                seen={seen}
                review={review}
                actions={actions}
                sources={
                  <SourceRows
                    terrain={shown.terrain}
                    pictures={pictures}
                    note={(source) => sourceNote(source, sizeText(atlas.tile))}
                  />
                }
                state={state}
              />
            )}
            {!showsJoins && entry.revision && (
              <SentTerrain
                {...props}
                revision={entry.revision}
                approving={!shown.approved}
              />
            )}
          </>
        }
      >
        <ReviewStage
          seen={seen}
          review={review}
          cell={cell}
          showsJoins={showsJoins}
        />
      </TerrainFrame>
      <ApproveTileset
        request={
          naming
            ? {
                name: entry.name,
                summary: `Saves all ${TERRAIN_TILES} tiles as one atlas${
                  board.broken.length === 0
                    ? ""
                    : `, as it is: ${breaksText(board.broken.length, "join")}`
                }.`,
              }
            : undefined
        }
        saving={approving}
        error={naming ? actions.error : undefined}
        duplicateOf={(name) => {
          const same = project?.generationRecords.find(
            ({ assetName }) => assetName === name
          )?.approvedRevision;
          return same && shortId("A", same.assetId);
        }}
        nextStep={send}
        onApprove={approve}
        onClose={() => {
          setNaming(false);
          steps.reset();
        }}
      />
    </>
  );
}

const breaksNowhere = ({ detail: { joins } }: SeenTerrain) =>
  joins.sideBySide.breaks.length + joins.stacked.breaks.length === 0;

/** The rebuild the user started here, until its atlas can be shown. */
function useRebuild({ orpc, projectId }: OpenedTerrainProps, arrived: boolean) {
  const queries = useQueryClient();
  const [started, setStarted] = useState<StartedRebuild>();
  const [stopped, setStopped] = useState<StoppedRebuild>();
  if (started !== undefined && arrived) {
    setStarted(undefined);
  }
  return {
    started: arrived ? undefined : started,
    stopped,
    handleStart: (next: StartedRebuild) => {
      setStopped(undefined);
      setStarted(next);
    },
    handleStop: () => {
      setStarted(undefined);
    },
    handleFailure: (why: StoppedRebuild) => {
      setStarted(undefined);
      setStopped(why);
      // The sources may be other files now.
      void queries.invalidateQueries({
        queryKey: orpc.tilesets.list.queryKey({ input: { projectId } }),
      });
    },
  };
}

type Read = UseQueryResult<SeenTerrain>;

/** An atlas that is still being read, or can't be. */
function UnreadTerrain({
  entry,
  read,
  onClose,
}: Pick<OpenedTerrainProps, "entry" | "onClose"> & { read: Read }) {
  const reason = read.isError
    ? tilesetErrorMessage(
        read.error,
        "The atlas could not be read. The files are still there."
      )
    : undefined;
  return (
    <TerrainFrame
      title={entry.name}
      note={
        entry.head === undefined
          ? "Approved atlas"
          : `${TERRAIN_TILES} tiles, not approved yet`
      }
      art={entry.artType}
      lineage={null}
      status={
        reason === undefined
          ? {
              tone: "muted",
              title: "Reading the atlas",
              detail: "its joins are checked now",
            }
          : {
              tone: "warning",
              title: "The atlas can't be shown",
              detail: "nothing was changed",
            }
      }
      onClose={onClose}
    >
      <div className="terrain-unread">
        {reason === undefined ? (
          <p>Reading the atlas…</p>
        ) : (
          <>
            <p role="alert">{reason}</p>
            <TilesetsButton
              size="small"
              onClick={() => {
                void read.refetch();
              }}
            >
              Try again
            </TilesetsButton>
          </>
        )}
      </div>
    </TerrainFrame>
  );
}

/** The screen for an approved atlas that is out of date, being rebuilt or
 * rebuilt. Nothing for every other terrain. */
function useReplacement(
  props: OpenedTerrainProps,
  store: TerrainStore,
  read: Read
) {
  const { orpc, projectId, entry, active } = props;
  const { head, revision } = entry;
  const stale =
    head === undefined &&
    revision !== undefined &&
    isOutOfDate(revision.terrain);
  const isRebuilt = head?.madeBy === "rebuild" && revision !== undefined;
  const arrived =
    head !== undefined && !read.isPlaceholderData && !read.isPending;
  const { started, stopped, handleStart, handleStop, handleFailure } =
    useRebuild(props, arrived);
  const approved = useQuery({
    ...inspectTerrainOptions(
      orpc.tilesets,
      projectId,
      revision?.result.resultId ?? ""
    ),
    enabled: active && (stale || isRebuilt),
  });
  if (started !== undefined && approved.data !== undefined) {
    return (
      <RebuildingTerrain
        {...props}
        store={store}
        seen={approved.data}
        rebuild={started}
        onStop={handleStop}
        onStopped={handleFailure}
      />
    );
  }
  if (stale) {
    return approved.data === undefined ? (
      <UnreadTerrain {...props} read={approved} />
    ) : (
      <StaleTerrain
        key={stopped === undefined ? "stale" : "stopped"}
        {...props}
        store={store}
        revision={revision}
        seen={approved.data}
        stopped={stopped}
        onRebuild={handleStart}
      />
    );
  }
  // Broken joins need the tools of the usual review.
  return isRebuilt && read.data !== undefined && breaksNowhere(read.data) ? (
    <RebuiltTerrain
      {...props}
      store={store}
      head={head}
      revision={revision}
      seen={read.data}
      before={approved.data}
      beforeFailed={approved.isError}
      busy={read.isPlaceholderData}
    />
  ) : undefined;
}

/** A saved terrain at full width: its ground, joins, sources and checks. */
export function OpenedTerrain(props: OpenedTerrainProps) {
  const { orpc, projectId, entry, active } = props;
  const shown = shownResult(entry);
  const read = useQuery({
    ...inspectTerrainOptions(orpc.tilesets, projectId, shown?.resultId ?? ""),
    enabled: active && shown !== undefined,
    placeholderData: keepPreviousData,
  });
  const store = useTerrainStore();
  const replacement = useReplacement(props, store, read);
  if (replacement !== undefined) {
    return replacement;
  }
  return shown === undefined || read.data === undefined ? (
    <UnreadTerrain {...props} read={read} />
  ) : (
    <ReadTerrain
      {...props}
      store={store}
      shown={shown}
      seen={read.data}
      busy={read.isPlaceholderData}
    />
  );
}
