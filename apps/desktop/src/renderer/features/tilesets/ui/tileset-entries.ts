import type {
  ClipAsset,
  GenerationJob,
  Project,
  Tileset,
  TilesetCandidate,
  TilesetContent,
  TilesetRevision,
} from "@gameartcraft/contracts";

import {
  directionKey,
  jobDirection,
} from "../../characters/ui/clips/clip-direction";
import { canApprove, slotCandidate } from "../../jobs/ui/job-view-model";
import type { Slot } from "../../jobs/ui/job-view-model";
import type { GeneratedTileset } from "./terrain/terrain-models";
import { activeRevision } from "./tileset-data";

type TilesetJob = GenerationJob & {
  request: { tileset: NonNullable<GenerationJob["request"]["tileset"]> };
};

/** The newest result of a slot. */
export type SlotHead = Pick<
  TilesetCandidate,
  | "resultId"
  | "madeBy"
  | "inputResultId"
  | "inputPreparedFrom"
  | "correctionParent"
>;

/** One place for a candidate: the request that fills it and what it holds. */
export interface TilesetSlot {
  id: string;
  ordinal: number;
  /** The latest request for it; missing once the journal is gone. */
  work?: { job: GenerationJob; slot: Slot };
  working: boolean;
  head?: SlotHead;
}

export interface TilesetEntry {
  id: string;
  name: string;
  content: TilesetContent;
  tileSize: number;
  artType: Tileset["artType"];
  slots: TilesetSlot[];
  revision?: TilesetRevision;
  /** What the first request still offers next to the approved one. */
  others?: TilesetSlot[];
  /** The job that first asked for it. */
  job?: GenerationJob;
}

export const isTilesetJob = (job: GenerationJob): job is TilesetJob =>
  job.request.tileset !== undefined;

/** Its answers are sheets, not pictures of the result. */
export const isPlatformJob = (job: GenerationJob) =>
  job.request.tileset?.content.kind === "platform";

const tilesetIdOf = (job: TilesetJob) =>
  job.request.tileset.replaces?.tilesetId ?? job.id;

/** Another surface asks for a tileset, and for one of its candidates. */
export interface TilesetOpenRequest {
  tilesetId: string;
  slotId?: string;
  screen: "progress" | "review";
}

/** Where the Tilesets tab shows a job, or one of its slots. */
export function tilesetRequest(
  job: GenerationJob,
  slotId?: string
): TilesetOpenRequest | undefined {
  if (!isTilesetJob(job)) {
    return undefined;
  }
  const slot =
    job.slots.find(({ id }) => id === slotId) ??
    job.slots.find((item) => slotCandidate(item) !== undefined);
  const ready = slot !== undefined && slotCandidate(slot) !== undefined;
  return {
    tilesetId: tilesetIdOf(job),
    slotId: job.request.tileset.replaces?.slotId ?? slot?.id,
    screen: ready ? "review" : "progress",
  };
}

/** A newer clip of a direction takes the old one's place, as in a slot. */
function setAsideRedrawn(
  jobs: readonly GenerationJob[],
  approved: ReadonlySet<string>,
  aside: Set<string>
) {
  // Jobs are newest first, so the first clip of a direction is its latest.
  const seen = new Set<string>();
  for (const job of jobs) {
    const direction = jobDirection(job);
    if (direction === undefined) {
      continue;
    }
    for (const slot of job.slots) {
      const clip = slotCandidate(slot);
      if (clip === undefined || aside.has(clip.resultId)) {
        continue;
      }
      const place = directionKey(direction);
      if (seen.has(place) && !approved.has(clip.resultId)) {
        aside.add(clip.resultId);
      }
      seen.add(place);
    }
  }
}

/** A new answer takes the place of older answers in the same slot. Approval
 * settles that slot and leaves the other slots open. */
export function reviewDecisions(
  jobs: readonly GenerationJob[],
  records: Project["generationRecords"],
  setAside: ReadonlySet<string>,
  /** The approved clips; they have no Revision among the records. */
  clips: readonly ClipAsset[] = []
) {
  const approved = new Set([
    ...records.flatMap(({ approvedCandidateResultId }) =>
      approvedCandidateResultId === undefined ? [] : [approvedCandidateResultId]
    ),
    ...clips.flatMap(({ approvedResultIds }) => approvedResultIds),
  ]);
  const aside = new Set(setAside);
  // A repaired or edited set keeps the Source of the answer it came from.
  const sources = new Set(
    records.flatMap(({ approvedRevision }) =>
      approvedRevision === undefined ? [] : [approvedRevision.sourceId]
    )
  );
  for (const related of Map.groupBy(
    jobs.filter(isTilesetJob),
    tilesetIdOf
  ).values()) {
    const answers = related.flatMap((job) =>
      job.slots.flatMap((slot) => {
        const answer = slotCandidate(slot);
        return answer === undefined
          ? []
          : [
              {
                ...answer,
                slotId: job.request.tileset.replaces?.slotId ?? slot.id,
              },
            ];
      })
    );
    const chosen = answers.filter(
      ({ resultId, sourceId }) =>
        approved.has(resultId) || sources.has(sourceId)
    );
    for (const { resultId } of chosen) {
      approved.add(resultId);
    }
    // Jobs are newest first, so the first answer of a slot is its latest.
    const chosenSlots = new Set(chosen.map(({ slotId }) => slotId));
    const seen = new Set<string>();
    for (const { resultId, slotId } of answers) {
      if (chosenSlots.has(slotId) || seen.has(slotId)) {
        aside.add(resultId);
      }
      seen.add(slotId);
    }
  }
  setAsideRedrawn(jobs, approved, aside);
  // Approving a copy made on this Mac decides the Candidate it came from.
  for (const resultId of clips.flatMap(
    ({ madeFromResultIds }) => madeFromResultIds ?? []
  )) {
    if (!approved.has(resultId)) {
      aside.add(resultId);
    }
  }
  return { approved, setAside: aside };
}

const isWorking = ({ status }: Slot) =>
  status === "waiting" ||
  status === "running" ||
  status === "candidateAwaitingTurn";

function headOf(
  saved: TilesetCandidate | undefined,
  work: TilesetSlot["work"],
  setAside: ReadonlySet<string>
): SlotHead | undefined {
  if (saved !== undefined || work === undefined) {
    return saved;
  }
  // The job knows a new answer before the list is read again.
  const answer = slotCandidate(work.slot);
  return answer !== undefined &&
    canApprove(work.slot) &&
    !setAside.has(answer.resultId)
    ? { resultId: answer.resultId, madeBy: "ai" }
    : undefined;
}

/** The answer came, and the user put it away. */
export function wasSetAside(slot: Slot, setAside: ReadonlySet<string>) {
  const answer = slotCandidate(slot);
  return answer !== undefined && setAside.has(answer.resultId);
}

/** Every place of a tileset with its newest request and result. */
function slotsOf(
  job: TilesetJob | undefined,
  saved: GeneratedTileset | undefined,
  related: readonly TilesetJob[],
  setAside: ReadonlySet<string>
): TilesetSlot[] {
  const candidates = saved?.candidates ?? [];
  const own = job?.slots ?? [];
  const places = new Map<string, number>([
    ...own.map((slot) => [slot.id, slot.ordinal] as const),
    ...candidates.map(({ slotId, ordinal }) => [slotId, ordinal] as const),
  ]);
  return [...places].map(([id, ordinal]) => {
    const again = related.find(
      ({ request }) => request.tileset.replaces?.slotId === id
    );
    const from = again ?? job;
    const slot = again?.slots[0] ?? own.find((item) => item.id === id);
    const work = from && slot && { job: from, slot };
    return {
      id,
      ordinal,
      work,
      working: work !== undefined && isWorking(work.slot),
      head: headOf(
        candidates.find(({ slotId }) => slotId === id),
        work,
        setAside
      ),
    };
  });
}

type Facts = Pick<TilesetEntry, "name" | "content" | "tileSize" | "artType">;

/** What the tileset is, as saved or as it was asked for. */
function factsOf(
  saved: GeneratedTileset | undefined,
  source: TilesetJob | undefined
): Facts | undefined {
  if (saved !== undefined) {
    const { content, tileSize, artType } = saved;
    return {
      name: activeRevision(saved)?.name ?? saved.name,
      content,
      tileSize,
      artType,
    };
  }
  if (source === undefined) {
    return undefined;
  }
  const { tileset, settings } = source.request;
  return {
    name: tileset.name,
    content: tileset.content,
    tileSize: settings?.targetSize?.width ?? 0,
    artType: settings?.artType ?? "pixelArt",
  };
}

function entryOf(
  id: string,
  saved: GeneratedTileset | undefined,
  /** Newest first. */
  related: readonly TilesetJob[],
  setAside: ReadonlySet<string>
): TilesetEntry | undefined {
  const facts = factsOf(saved, related[0]);
  if (facts === undefined) {
    return undefined;
  }
  const job = related.find((item) => item.id === id);
  const revision = activeRevision(saved);
  if (revision !== undefined) {
    // The core lists the changes to the approved one apart from what the first
    // requests still offer.
    const slots = slotsOf(undefined, saved, [], setAside);
    const open = saved?.otherCandidates ?? [];
    const others = slotsOf(
      job,
      saved && { ...saved, candidates: open },
      related,
      setAside
    ).filter((slot) => open.some(({ slotId }) => slotId === slot.id));
    return {
      id,
      ...facts,
      slots,
      revision,
      others: others.toSorted((a, b) => a.ordinal - b.ordinal),
      job,
    };
  }
  const slots = slotsOf(job, saved, related, setAside);
  const open = slots.some(
    ({ head, working, work }) =>
      head !== undefined ||
      working ||
      (work !== undefined && !wasSetAside(work.slot, setAside))
  );
  return open
    ? {
        id,
        ...facts,
        slots: slots.toSorted((a, b) => a.ordinal - b.ordinal),
        job,
      }
    : undefined;
}

/** The one a request means: a candidate approved after another one of its job
 * is a tileset of its own, and goes by its slot. */
export const openedIn = <Entry extends { id: string }>(
  entries: readonly Entry[],
  opened: Pick<TilesetOpenRequest, "tilesetId" | "slotId"> | undefined
) =>
  entries.find(({ id }) => id === opened?.slotId) ??
  entries.find(({ id }) => id === opened?.tilesetId);

/** Every tileset of the project, newest first: jobs know what is being drawn,
 * the list knows what is saved. */
export function tilesetEntries(
  jobs: readonly GenerationJob[],
  tilesets: readonly GeneratedTileset[],
  setAside: ReadonlySet<string>
): TilesetEntry[] {
  const related = Map.groupBy(jobs.filter(isTilesetJob), tilesetIdOf);
  const own = jobs.filter(
    (job) => isTilesetJob(job) && job.request.tileset.replaces === undefined
  );
  const ids = new Set([
    ...own.map(({ id }) => id),
    ...tilesets.map(({ id }) => id),
    ...related.keys(),
  ]);
  return [...ids].flatMap((id) => {
    const entry = entryOf(
      id,
      tilesets.find((item) => item.id === id),
      related.get(id) ?? [],
      setAside
    );
    return entry === undefined ? [] : [entry];
  });
}
