import type { GenerationJob } from "@gameartcraft/contracts";
import { useState } from "react";
import type { ComponentProps, ReactNode } from "react";

import { shortId } from "../../editor/ui/workspace/editor-env";
import { slotName } from "../../jobs/ui/job-view-model";
import { useRetrySlot } from "../../jobs/ui/retry-slot";
import { PersistenceAlert } from "../../jobs/ui/workspace/job-detail";
import { OtherCandidates } from "./components/approved-parts";
import type { ApprovedAction } from "./components/approved-parts";
import { ApprovedTexture } from "./components/approved-texture";
import { ApprovedTileset } from "./components/approved-tileset";
import { PlatformReview } from "./components/platform-review";
import { ProgressScreen } from "./components/progress-screen";
import type { ProgressAction } from "./components/progress-screen";
import type { SetAction } from "./components/set-inspector";
import { TextureReview } from "./components/texture-review";
import { UnreadApproved } from "./components/unread-candidate";
import { ApproveTileset } from "./forms/approve-tileset";
import { SentLine } from "./sent-tilesets";
import { brokenPlace } from "./tile-layout";
import { tilesetErrorMessage } from "./tileset-data";
import type { SeenResult } from "./tileset-data";
import { fitName } from "./tileset-draft";
import type {
  SlotHead,
  TilesetEntry,
  TilesetOpenRequest,
  TilesetSlot,
} from "./tileset-entries";
import type {
  ActionStatus,
  GroundSelection,
  PlatformReviewView,
  SetCheck,
  SlotRetry,
  TextureReviewView,
  TileLayout,
} from "./tileset-models";
import { breaksText, counted } from "./tileset-text";
import {
  approvedModel,
  failedAgain,
  headLabel,
  platformReview,
  progressModel,
  textureReview,
} from "./tileset-view";
import type { ResultRead, ViewContext } from "./tileset-view";
import type {
  TilesetEditing,
  TilesetsWorkspaceProps,
} from "./tilesets-workspace";
import { remakeInput, useStartTileset } from "./use-tileset-requests";
import { useStopRequests, useTilesetSteps } from "./use-tileset-steps";

type TilesetScreen = TilesetOpenRequest["screen"];

const setActions = [
  "approve",
  "edit",
  "addExtra",
  "fill",
  "undo",
  "remake",
] as const satisfies readonly SetAction[];
const textureActions = ["approve", "edit", "undo", "remake"] as const;
const approvedActions = ["thin", "extra", "edit"] as const;
const actionOf = <A extends string>(
  action: string | undefined,
  actions: readonly A[]
) => actions.find((item) => item === action);

const usualTile = 14;

/** The tile to look at first: one with a problem, if there is one. */
function firstTile(check: SetCheck | undefined, layout: TileLayout) {
  if (check?.state === "breaks" && check.breaks[0] !== undefined) {
    const [join] = check.breaks;
    return { tile: join.tile, place: brokenPlace(layout, join) ?? 0 };
  }
  let tile: number | undefined;
  if (check?.state === "missing") {
    tile = check.missing[0]?.tile;
  } else if (check?.state === "breaks") {
    tile = check.blockedSides?.[0];
  } else if (check?.state === "filled") {
    tile = (check.tiles[0] ?? check.thin?.[0])?.tile;
  }
  return { tile: tile ?? usualTile, place: 0 };
}

function faultsOf(seen: SeenResult) {
  if (seen.kind === "texture") {
    const { leftToRight, topToBottom } = seen.seams;
    const pixels = leftToRight.prepared + (topToBottom?.prepared ?? 0);
    return pixels === 0
      ? undefined
      : `${counted(pixels, "edge pixel")} still ${pixels === 1 ? "jumps" : "jump"}`;
  }
  const { joins, blockedSides } = seen.detail.check;
  const breaks = joins?.breaks.length ?? 0;
  const parts = [
    ...(breaks === 0 ? [] : [breaksText(breaks, "join")]),
    ...(blockedSides.length === 0
      ? []
      : [`${counted(blockedSides.length, "tile")} with a blocked side`]),
  ];
  return parts.length === 0 ? undefined : parts.join(" and ");
}

function savedText(seen: SeenResult) {
  if (seen.kind === "texture") {
    return `the ${seen.prepared.width} × ${seen.prepared.height} texture`;
  }
  const { set, extras } = seen.detail;
  return `all ${set + extras.flatTop + extras.solid} tiles as one set`;
}

function othersText(others: number) {
  if (others === 0) {
    return "";
  }
  return others === 1
    ? " You can still approve the other candidate later."
    : ` You can still approve the other ${others} candidates later.`;
}

function openJobs(entry: TilesetEntry): GenerationJob[] {
  const open = entry.slots.flatMap(({ working, work }) =>
    working && work !== undefined ? [work.job] : []
  );
  return [...new Set(open)];
}

type OpenedProps = Pick<
  TilesetsWorkspaceProps,
  "orpc" | "project" | "setAside" | "changeSetAside"
> & {
  entry: TilesetEntry;
  slotId?: string;
  screen: TilesetScreen;
  reads: ReadonlyMap<string, ResultRead>;
  usage: ViewContext["usage"];
  aiUnavailable?: string;
  /** The style the project holds now; unset while it is not known. */
  savedStyleId?: string | null;
  onOpen: (next: { slotId?: string; screen?: TilesetScreen }) => void;
  onEdit: (editing: TilesetEditing) => void;
  /** Opens the Godot delivery of the approved set. */
  onSend: () => void;
  /** Starts a terrain with the approved texture on top. */
  onJoin: () => void;
};

/** New requests for a tileset that already exists. */
function useRedraw({
  orpc,
  project,
  entry,
  aiUnavailable,
  savedStyleId,
  onOpen,
}: OpenedProps) {
  const start = useStartTileset(orpc.jobs, project.id);
  const { retry, error } = useRetrySlot(orpc.jobs, project.id);
  const styleId = entry.job?.request.styleProfileId;
  const styleGone =
    savedStyleId !== undefined &&
    styleId !== undefined &&
    styleId !== savedStyleId;
  const blocked =
    aiUnavailable ??
    (styleGone
      ? "The style this tileset was made with is gone. Make a new tileset instead."
      : undefined);
  const pendingFor = (slotId: string) =>
    start.pending && start.variables?.tileset?.replaces?.slotId === slotId;
  const remake = (slot: TilesetSlot) => {
    start.send(remakeInput(entry, slot.id), () => {
      onOpen({ slotId: slot.id, screen: "progress" });
    });
  };
  const retryOf = (slot: TilesetSlot): SlotRetry => {
    const { work } = slot;
    const attempt = work?.slot.attempts.at(-1);
    if (work?.slot.retryEligible === true && attempt !== undefined) {
      return {
        pending: retry.isPending && retry.variables.slotId === work.slot.id,
        disabledReason: aiUnavailable,
        handleRetry: () => {
          retry.mutate({
            projectId: project.id,
            jobId: work.job.id,
            slotId: work.slot.id,
            attemptId: attempt.id,
          });
        },
      };
    }
    return {
      pending: pendingFor(slot.id),
      disabledReason: blocked,
      handleRetry: () => {
        remake(slot);
      },
    };
  };
  return {
    blocked,
    pendingFor,
    remake,
    retryOf,
    startError: start.error,
    retryError: retry.isError ? error : undefined,
  };
}

type Steps = ReturnType<typeof useTilesetSteps>;
type Redraw = ReturnType<typeof useRedraw>;

function openEditor(
  { entry, onEdit }: OpenedProps,
  steps: Steps,
  target: SeenResult,
  from: { label: string; ai: boolean }
) {
  const [subtitle, checkLabel] =
    target.kind === "platform"
      ? ["Platform tileset", "Check this set"]
      : ["Texture", "Check this texture"];
  steps.openInEditor(target, from.ai, (input) => {
    onEdit({
      input,
      hd: entry.artType === "hd",
      checkLabel,
      origin: {
        breadcrumb: `Tilesets › ${entry.name}`,
        title: `Edit ${from.label}`,
        subtitle,
        inputLabel: from.label,
      },
    });
  });
}

/** The candidates that can be looked at now, and the way to one of them. */
function reviewable(slots: readonly TilesetSlot[]) {
  const shown = slots.flatMap((slot) =>
    slot.head === undefined || slot.working ? [] : [{ slot, head: slot.head }]
  );
  return {
    shown,
    byResult: (resultId: string) =>
      shown.find(({ head }) => head.resultId === resultId),
  };
}

function OpenedApproved({
  revision,
  steps,
  ...props
}: OpenedProps & {
  revision: NonNullable<TilesetEntry["revision"]>;
  steps: Steps;
}) {
  const { resultId } = revision.result;
  const read = props.reads.get(resultId);
  const target = read?.data;
  if (target === undefined) {
    const error = read?.error ?? null;
    return (
      <UnreadApproved
        name={revision.name}
        reason={
          error === null
            ? undefined
            : tilesetErrorMessage(
                error,
                "The approved picture could not be read. The files are still there."
              )
        }
        onRetry={() => {
          void read?.refetch();
        }}
      />
    );
  }
  const status: ActionStatus<ApprovedAction> = {
    pending: actionOf(steps.pending?.action, approvedActions),
    error: steps.errorOf(resultId),
  };
  const handleAction = (action: ApprovedAction) => {
    if (action === "edit") {
      openEditor(props, steps, target, {
        label: `R${revision.number}`,
        ai: false,
      });
    } else if (action === "send") {
      props.onSend();
    } else if (action === "join") {
      props.onJoin();
    } else {
      steps.derive(action, target, {
        type: action === "thin" ? "thinPieces" : "extraTiles",
      });
    }
  };
  const approved = approvedModel(revision, props.entry, target);
  const others = (
    <OtherCandidates
      candidates={reviewable(props.entry.others ?? []).shown.map(
        ({ slot, head }) => ({
          id: slot.id,
          slot: slotName(slot),
          label: headLabel(head),
        })
      )}
      onOpen={(id) => {
        props.onOpen({ slotId: id, screen: "review" });
      }}
    />
  );
  return approved.kind === "platform" ? (
    <ApprovedTileset
      model={approved.model}
      godot={
        <SentLine
          orpc={props.orpc}
          projectId={props.project.id}
          revision={revision}
        />
      }
      others={others}
      status={status}
      onAction={handleAction}
    />
  ) : (
    <ApprovedTexture
      model={approved.model}
      others={others}
      status={status}
      onAction={handleAction}
    />
  );
}

function OpenedProgress({
  redraw,
  context,
  selectedId,
  ...props
}: OpenedProps & {
  redraw: Redraw;
  context: ViewContext;
  selectedId?: string;
}) {
  const { entry, orpc, project, onOpen } = props;
  const stop = useStopRequests(orpc.jobs, project.id);
  const { byResult } = reviewable(entry.slots);
  const jobs = openJobs(entry);
  const stopping =
    stop.isPending || jobs.some(({ cancelRequested }) => cancelRequested);
  const status: ActionStatus<ProgressAction> = {
    pending: stopping ? "stop" : undefined,
    error:
      redraw.startError ??
      redraw.retryError ??
      (stop.isError
        ? "The requests could not be stopped. Try again."
        : undefined),
  };
  return (
    <ProgressScreen
      model={progressModel(entry, selectedId, context)}
      status={status}
      onSelect={(resultId) => {
        onOpen({ slotId: byResult(resultId)?.slot.id });
      }}
      onReview={(resultId) => {
        onOpen({ slotId: byResult(resultId)?.slot.id, screen: "review" });
      }}
      onStop={() => {
        stop.mutate(jobs);
      }}
    />
  );
}

/** Starts at the tile that needs a look until the user picks another. */
function PlatformScreen({
  view,
  ...props
}: Omit<ComponentProps<typeof PlatformReview>, "view"> & {
  view: Omit<PlatformReviewView, "selection"> & {
    selection?: GroundSelection;
  };
}) {
  const { slots, selectedId } = props.model;
  const shown = slots.find(
    (slot) => slot.state === "ready" && slot.id === selectedId
  );
  const check = shown?.state === "ready" ? shown.check : undefined;
  return (
    <PlatformReview
      {...props}
      view={{
        ...view,
        selection: view.selection ?? firstTile(check, props.model[view.ground]),
      }}
    />
  );
}

function OpenedReview({
  redraw,
  steps,
  context,
  chosen: { slot: chosen, head },
  suggestedName,
  ...props
}: OpenedProps & {
  /** What the approval dialog starts with. */
  suggestedName: string;
  redraw: Redraw;
  steps: Steps;
  context: ViewContext;
  chosen: { slot: TilesetSlot; head: SlotHead };
}) {
  const { entry, project, reads, changeSetAside, onOpen } = props;
  const [naming, setNaming] = useState<SeenResult>();
  const [view, setView] = useState<
    Omit<PlatformReviewView, "selection"> & { selection?: GroundSelection }
  >({ mode: "single", ground: "sample", extra: "split" });
  const [textureView, setTextureView] = useState<TextureReviewView>({
    mode: "single",
    layout: "three",
    outline: true,
  });
  const { shown, byResult } = reviewable(entry.slots);
  const selectResult = (resultId: string) => {
    if (view.mode === "single") {
      setView({ ...view, selection: undefined, join: undefined });
    }
    onOpen({ slotId: byResult(resultId)?.slot.id });
  };
  const approve = (target: SeenResult, name?: string) => {
    steps.approve(
      target,
      {
        ...(name !== undefined && { name }),
        acceptFaults: faultsOf(target) !== undefined,
      },
      () => {
        setNaming(undefined);
      }
    );
  };
  const askApproval = (target: SeenResult) => {
    steps.reset();
    if (entry.revision === undefined) {
      setNaming(target);
    } else {
      approve(target);
    }
  };
  const actOn = (action: SetAction, target: SeenResult, from: SlotHead) => {
    if (action === "approve") {
      askApproval(target);
    } else if (action === "edit") {
      openEditor(props, steps, target, {
        label: headLabel(from),
        ai: from.madeBy === "ai",
      });
    } else if (action === "addExtra") {
      steps.derive("addExtra", target, { type: "extraTiles" });
    } else if (target.kind === "platform") {
      steps.derive("fill", target, {
        type: "fill",
        tiles: target.detail.check.missing.flatMap(({ tile, sources }) =>
          sources === null ? [] : [tile]
        ),
      });
    }
  };
  const handleAction = (action: SetAction, { id }: { id: string }) => {
    const picked = byResult(id);
    if (picked === undefined) {
      return;
    }
    const target = reads.get(id)?.data;
    if (action === "remake") {
      redraw.remake(picked.slot);
    } else if (action === "undo") {
      changeSetAside([id], true);
    } else if (target !== undefined) {
      actOn(action, target, picked.head);
    }
  };
  const showProgress = () => {
    onOpen({ screen: "progress" });
  };
  const status: ActionStatus<SetAction> = {
    pending: redraw.pendingFor(chosen.id)
      ? "remake"
      : actionOf(steps.pending?.action, setActions),
    error:
      naming === undefined
        ? (steps.errorOf(head.resultId) ??
          redraw.startError ??
          failedAgain(chosen))
        : undefined,
    aiUnavailable: redraw.blocked,
  };
  const review =
    entry.content.kind === "texture" ? (
      <TextureReview
        model={textureReview(entry, head.resultId, context)}
        view={textureView}
        status={{
          ...status,
          pending: actionOf(status.pending, textureActions),
        }}
        onView={setTextureView}
        onSelect={selectResult}
        onAction={handleAction}
        onProgress={showProgress}
      />
    ) : (
      <PlatformScreen
        model={platformReview(entry, head.resultId, context)}
        view={view}
        status={status}
        onView={setView}
        onSelect={selectResult}
        onAction={handleAction}
        onProgress={showProgress}
      />
    );
  const faults = naming && faultsOf(naming);
  return (
    <>
      {review}
      <ApproveTileset
        request={
          naming && {
            name: suggestedName,
            summary: `Saves ${savedText(naming)}${faults === undefined ? "" : `, as it is: ${faults}`}.${othersText(shown.length - 1)}`,
          }
        }
        saving={steps.pending?.action === "approve"}
        error={naming && steps.errorOf(naming.resultId)}
        duplicateOf={(name) => {
          const same = project.generationRecords.find(
            ({ assetName }) => assetName === name
          )?.approvedRevision;
          return same && shortId("A", same.assetId);
        }}
        onApprove={(name) => {
          if (naming !== undefined) {
            approve(naming, name);
          }
        }}
        onClose={() => {
          setNaming(undefined);
          steps.reset();
        }}
      />
    </>
  );
}

/** One tileset: its requests, the review of its candidates or the approved
 * set. */
export function OpenedTileset({ entry: opened, ...rest }: OpenedProps) {
  const { orpc, project, slotId, screen, reads, setAside, usage } = rest;
  // Another candidate of an approved one is reviewed like before the approval.
  const another = opened.others?.find(({ id }) => id === slotId);
  const entry =
    another === undefined
      ? opened
      : { ...opened, revision: undefined, slots: opened.others ?? [] };
  const props: OpenedProps = { ...rest, entry };
  const steps = useTilesetSteps(orpc, project.id);
  const redraw = useRedraw(props);
  const context: ViewContext = {
    reads,
    setAside,
    usage,
    retryOf: redraw.retryOf,
  };
  const { shown } = reviewable(entry.slots);
  const chosen = shown.find(({ slot }) => slot.id === slotId) ?? shown[0];
  const alerts = [
    ...new Set(entry.slots.flatMap(({ work }) => (work ? [work.job] : []))),
  ].filter((job) => job.persistenceFailure !== null);
  let content: ReactNode;
  if (entry.revision !== undefined && entry.slots.length === 0) {
    content = (
      <OpenedApproved {...props} revision={entry.revision} steps={steps} />
    );
  } else if (screen === "progress" || chosen === undefined) {
    content = (
      <OpenedProgress
        {...props}
        redraw={redraw}
        context={context}
        selectedId={chosen?.head.resultId}
      />
    );
  } else {
    content = (
      <OpenedReview
        {...props}
        redraw={redraw}
        steps={steps}
        context={context}
        chosen={chosen}
        suggestedName={
          another === undefined
            ? entry.name
            : fitName(`${entry.name} ${another.ordinal}`)
        }
      />
    );
  }
  return (
    <div className="tilesets-opened" data-art={entry.artType}>
      {alerts.map((job) => (
        <PersistenceAlert key={job.id} job={job} />
      ))}
      {content}
    </div>
  );
}
