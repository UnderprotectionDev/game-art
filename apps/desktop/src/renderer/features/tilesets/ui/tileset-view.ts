import type { UsageLimit } from "@gameartcraft/contracts";
import { formatClock } from "@gameartcraft/ui/lib/data-format";

import {
  latestAttempt,
  pngInvalid,
  shortCandidateId,
  slotName,
} from "../../jobs/ui/job-view-model";
import { coverTile, setCheck } from "./tileset-check";
import {
  setPicture,
  tilesetErrorCode,
  tilesetErrorMessage,
} from "./tileset-data";
import type { PlatformDetail, SeenResult } from "./tileset-data";
import { wasSetAside } from "./tileset-entries";
import type { SlotHead, TilesetEntry, TilesetSlot } from "./tileset-entries";
import type {
  ApprovedModel,
  ApprovedTextureModel,
  LocalStep,
  OpenSlot,
  PlatformCandidate,
  PlatformReviewModel,
  ProgressModel,
  RailItem,
  Replacement,
  SlotRetry,
  TextureCandidate,
  TextureReviewModel,
  UnreadCandidate,
} from "./tileset-models";
import { platformSets } from "./tileset-tiles";

/** Looking at one result: the answer, or why there is none. */
export interface ResultRead {
  data?: SeenResult;
  error: unknown;
  refetch: () => unknown;
}

export interface ViewContext {
  reads: ReadonlyMap<string, ResultRead>;
  setAside: ReadonlySet<string>;
  usage?: UsageLimit["state"];
  retryOf?: (slot: TilesetSlot) => SlotRetry | undefined;
}

/** The label a result got when the AI answer first arrived stays while it is
 * only prepared for the Editor. */
export const headLabel = ({ resultId, madeBy, inputResultId }: SlotHead) =>
  shortCandidateId({
    resultId:
      madeBy === "prepare" && inputResultId !== undefined
        ? inputResultId
        : resultId,
  });

const localSteps: Partial<Record<SlotHead["madeBy"], LocalStep["step"]>> = {
  fill: "fill",
  extraTiles: "extraTiles",
  thinPieces: "thinPieces",
  editor: "edit",
};

function madeHere(
  { madeBy, inputResultId, inputPreparedFrom }: SlotHead,
  entry: TilesetEntry
): LocalStep | undefined {
  const step = localSteps[madeBy];
  if (step === undefined || inputResultId === undefined) {
    return undefined;
  }
  return {
    step,
    from:
      entry.revision?.result.resultId === inputResultId
        ? `R${entry.revision.number}`
        : shortCandidateId({ resultId: inputPreparedFrom ?? inputResultId }),
  };
}

const usedUp = "The usage limit was reached. Nothing was made.";

function failureReason(work: NonNullable<TilesetSlot["work"]>) {
  const { slot } = work;
  if (pngInvalid(slot)) {
    return "The picture is missing or damaged.";
  }
  if (slot.status === "preparationFailed") {
    return "The Palette Lock could not be applied.";
  }
  if (slot.status === "unknown") {
    return "The answer never arrived, so the request may have been counted. Trying again sends a new one.";
  }
  if (slot.status === "candidateTurnIncomplete") {
    return "The request was cut off.";
  }
  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- Every other end reads the same.
  switch (latestAttempt(slot)?.terminal) {
    case "usageLimit": {
      return usedUp;
    }
    case "toolUnavailable": {
      return "Codex could not use its image tool.";
    }
    case "timeout": {
      return "Codex took too long to answer.";
    }
    case "interrupted": {
      return "The request was cut off.";
    }
    default: {
      return "Codex returned no picture.";
    }
  }
}

function openSlot(
  slot: TilesetSlot,
  entry: TilesetEntry,
  { setAside, usage, retryOf }: ViewContext
): OpenSlot {
  const name = slotName(slot);
  const { work } = slot;
  if (work === undefined) {
    return { slot: name, state: "stopped" };
  }
  const { status } = work.slot;
  if (status === "running" || status === "candidateAwaitingTurn") {
    const startedAt = latestAttempt(work.slot)?.startedAt;
    return {
      slot: name,
      state: "drawing",
      startedAt:
        startedAt === undefined ? undefined : formatClock(new Date(startedAt)),
    };
  }
  if (status === "waiting") {
    const before = entry.slots.findLast(
      (item) => item.working && item.ordinal < slot.ordinal
    );
    return {
      slot: name,
      state: "waiting",
      after: before && slotName(before),
      paused: work.job.paused || (usage !== undefined && usage !== "available"),
    };
  }
  if (wasSetAside(work.slot, setAside)) {
    return { slot: name, state: "setAside" };
  }
  const retry = retryOf?.(slot);
  return status === "cancelled"
    ? { slot: name, state: "stopped", retry }
    : { slot: name, state: "failed", reason: failureReason(work), retry };
}

/** Why drawing a candidate again gave nothing, while the earlier one stays. */
export function failedAgain({
  head,
  work,
  working,
}: TilesetSlot): string | undefined {
  if (head === undefined || work === undefined || working) {
    return undefined;
  }
  const { status } = work.slot;
  return work.job.request.tileset?.replaces === undefined ||
    status === "succeeded" ||
    status === "candidateTurnIncomplete"
    ? undefined
    : `Making it again failed. ${status === "cancelled" ? "It was stopped." : failureReason(work)} The earlier candidate is still here.`;
}

function unread(
  slot: TilesetSlot,
  head: SlotHead,
  read: ResultRead | undefined
): UnreadCandidate {
  const base = {
    slot: slotName(slot),
    id: head.resultId,
    label: headLabel(head),
  };
  if (read === undefined || read.error === null) {
    return { ...base, state: "checking" };
  }
  return tilesetErrorCode(read.error) === "SHEET_UNREADABLE"
    ? { ...base, state: "unreadable" }
    : {
        ...base,
        state: "unavailable",
        reason: tilesetErrorMessage(
          read.error,
          "This Mac could not check the tiles. The files are still there."
        ),
        onRetry: () => {
          void read.refetch();
        },
      };
}

/** Every slot of a tileset, with `ready` for the ones that can be shown. */
function slotsOf<Ready>(
  entry: TilesetEntry,
  context: ViewContext,
  ready: (
    data: SeenResult,
    base: {
      state: "ready";
      slot: string;
      id: string;
      label: string;
      made?: LocalStep;
    }
  ) => Ready
) {
  return entry.slots.map((slot) => {
    const { head } = slot;
    if (head === undefined || slot.working) {
      return openSlot(slot, entry, context);
    }
    const read = context.reads.get(head.resultId);
    return read?.data === undefined
      ? unread(slot, head, read)
      : ready(read.data, {
          state: "ready",
          slot: slotName(slot),
          id: head.resultId,
          label: headLabel(head),
          made: madeHere(head, entry),
        });
  });
}

const unshown = (base: { slot: string; id: string; label: string }) =>
  ({
    slot: base.slot,
    id: base.id,
    label: base.label,
    state: "checking",
  }) as const;

function replacementOf(entry: TilesetEntry): Replacement | undefined {
  return (
    entry.revision && {
      current: `R${entry.revision.number}`,
      next: `R${entry.revision.number + 1}`,
    }
  );
}

export function platformReview(
  entry: TilesetEntry,
  selectedId: string,
  context: ViewContext
): PlatformReviewModel {
  const chosen = context.reads.get(selectedId)?.data;
  let set: 23 | 47 = entry.content.kind === "platform" ? entry.content.set : 23;
  if (chosen?.kind === "platform") {
    ({ set } = chosen.detail);
  }
  return {
    name: entry.name,
    ...platformSets[set],
    selectedId,
    replacement: replacementOf(entry),
    slots: slotsOf(
      entry,
      context,
      (data, base): PlatformCandidate | UnreadCandidate =>
        data.kind === "platform"
          ? {
              ...base,
              atlas: data.atlas,
              cover: coverTile(data.detail),
              check: setCheck(data.detail, data.atlas),
            }
          : unshown(base)
    ),
  };
}

const tileOf = (entry: TilesetEntry) => ({
  width: entry.tileSize,
  height: entry.tileSize,
});
const repeatsOf = (entry: TilesetEntry) =>
  entry.content.kind === "texture" && entry.content.repeats === "sideways"
    ? "sideways"
    : "every";

export function textureReview(
  entry: TilesetEntry,
  selectedId: string,
  context: ViewContext
): TextureReviewModel {
  return {
    name: entry.name,
    size: tileOf(entry),
    repeats: repeatsOf(entry),
    selectedId,
    replacement: replacementOf(entry),
    slots: slotsOf(
      entry,
      context,
      (data, base): TextureCandidate | UnreadCandidate =>
        data.kind === "texture"
          ? {
              ...base,
              source: data.source,
              prepared: data.prepared,
              seams: data.seams,
            }
          : unshown(base)
    ),
  };
}

export function progressModel(
  entry: TilesetEntry,
  selectedId: string | undefined,
  context: ViewContext
): ProgressModel {
  const { content, tileSize, job } = entry;
  const size = `${tileSize} × ${tileSize}`;
  const style = job?.artDirection?.profile?.name;
  const facts =
    content.kind === "platform"
      ? [
          {
            label: "Build",
            value:
              content.set === 23
                ? "Hills and caves"
                : "Hills, caves and thin pieces",
          },
          { label: "Tiles", value: `${content.set}, ${size}` },
          { label: "Surface", value: content.surface },
          { label: "Inside", value: content.inside },
        ]
      : [
          { label: "Tile", value: size },
          {
            label: "Repeats",
            value:
              content.repeats === "sideways" ? "Sideways only" : "Every side",
          },
          { label: "Ground", value: content.description },
        ];
  return {
    name: entry.name,
    kind: content.kind,
    selectedId,
    facts:
      style === undefined
        ? facts
        : [...facts, { label: "Style", value: style }],
    slots: slotsOf(entry, context, (data, { state, slot, id, label }) => ({
      state,
      slot,
      id,
      label,
      picture:
        data.kind === "platform"
          ? ({
              kind: "ground",
              atlas: data.atlas,
              layout: platformSets[data.detail.set].sample,
            } as const)
          : ({ kind: "texture", picture: data.prepared } as const),
    })),
  };
}

const sendUnavailable =
  "Sending tilesets to Godot is not available yet. The PNG is in your project.";

const approvedFacts = (revision: NonNullable<TilesetEntry["revision"]>) => ({
  name: revision.name,
  revision: `R${revision.number}`,
  from: shortCandidateId({
    resultId: revision.candidatePreparedFrom ?? revision.candidateResultId,
  }),
  file: revision.result.imagePath,
  sendUnavailable,
});

export function approvedModel(
  revision: NonNullable<TilesetEntry["revision"]>,
  entry: TilesetEntry,
  data: SeenResult
):
  | { kind: "platform"; model: ApprovedModel }
  | { kind: "texture"; model: ApprovedTextureModel } {
  if (data.kind === "texture") {
    return {
      kind: "texture",
      model: {
        ...approvedFacts(revision),
        size: tileOf(entry),
        repeats: repeatsOf(entry),
        picture: data.prepared,
        seams: data.seams,
      },
    };
  }
  const { set, extras } = data.detail;
  return {
    kind: "platform",
    model: {
      ...approvedFacts(revision),
      ...platformSets[set],
      atlas: data.atlas,
      check: setCheck(data.detail, data.atlas),
      additions: [
        ...(set === 23 ? (["thin"] as const) : []),
        ...(extras.flatTop + extras.solid === 0 ? (["extra"] as const) : []),
      ],
    },
  };
}

/** The result that stands for a tileset in the list. */
export function coverResult(entry: TilesetEntry) {
  return (
    entry.revision?.result.resultId ??
    entry.slots.find(({ head }) => head !== undefined)?.head?.resultId
  );
}

const railEdge = 48;

/** The fewest tiles to blame for the faults of an approved set: a tile with a
 * hole breaks the join with each of its neighbours. */
function brokenTiles({ check }: PlatformDetail) {
  const tiles = new Set(check.blockedSides);
  let open = (check.joins?.breaks ?? []).map(({ join }) => [
    join.first,
    join.second,
  ]);
  while (open.length > 0) {
    const counts = Map.groupBy(
      open.flatMap((pair) => [...new Set(pair)]),
      (tile) => tile
    );
    const [[worst] = []] = [...counts].toSorted(
      ([, a], [, b]) => b.length - a.length
    );
    if (worst === undefined) {
      break;
    }
    tiles.add(worst);
    open = open.filter((pair) => !pair.includes(worst));
  }
  return tiles.size;
}

function railStatus(
  entry: TilesetEntry,
  cover: SeenResult | undefined
): RailItem["status"] {
  const ready = entry.slots.filter(
    ({ head, working }) => head !== undefined && !working
  ).length;
  if (entry.slots.some(({ working }) => working)) {
    return { state: "making", ready, total: entry.slots.length };
  }
  if (ready > 0) {
    return { state: "review", count: ready };
  }
  if (entry.revision === undefined) {
    return { state: "failed" };
  }
  const tiles = cover?.kind === "platform" ? brokenTiles(cover.detail) : 0;
  return tiles === 0 ? { state: "approved" } : { state: "breaks", tiles };
}

export function railItem(
  entry: TilesetEntry,
  reads: ViewContext["reads"]
): RailItem {
  const cover = coverResult(entry);
  const data = cover === undefined ? undefined : reads.get(cover)?.data;
  const base = {
    id: entry.id,
    name: entry.name,
    status: railStatus(entry, data),
  };
  if (entry.content.kind === "texture") {
    return {
      ...base,
      kind: "texture",
      size: tileOf(entry),
      thumbnail:
        data?.kind === "texture"
          ? { ...data.prepared, scale: railEdge / data.prepared.width }
          : null,
    };
  }
  if (data?.kind !== "platform") {
    return {
      ...base,
      kind: "platform",
      tiles: entry.content.set,
      thumbnail: null,
    };
  }
  const { detail } = data;
  return {
    ...base,
    kind: "platform",
    tiles: detail.set + detail.extras.flatTop + detail.extras.solid,
    thumbnail: setPicture(data),
  };
}
