import type {
  CharacterView,
  CharacterViews,
  Facing,
  GenerationJob,
} from "@gameartcraft/contracts";

import { straightFacings } from "./view-words";
import type { DirectionCount } from "./view-words";

/** Why a picture was rejected. A new request offers it as its note. */
export type Rejected = Pick<
  Extract<CharacterView, { state: "rejected" }>,
  "plan" | "rejection"
>;

/** A facing without a saved picture: nothing yet, or a job on its way. */
export type JobTile =
  | { state: "missing"; facing: Facing }
  | { state: "making"; facing: Facing; jobId: string }
  | {
      state: "failed";
      facing: Facing;
      jobId: string;
      slotId: string;
      /** The picture that this job should have replaced. */
      rejected?: Rejected;
    };

/** What the grid shows for one facing: the saved view, or a job on its way. */
export type ViewTile = JobTile | CharacterView;

/** What the next step for a direction follows from. */
export type DecisionTile =
  | JobTile
  | Exclude<CharacterView, { state: "approved" }>
  | {
      state: "approved";
      facing: Facing;
      /** A redraw that was rejected since. */
      rejected?: Rejected;
    };

/** What the last answer to a request was, until a newer one is approved. */
export function rejectedIn(tile: DecisionTile): Rejected | undefined {
  if (tile.state === "rejected") {
    return tile;
  }
  return tile.state === "approved" || tile.state === "failed"
    ? tile.rejected
    : undefined;
}

export type ViewJobs = readonly Pick<
  GenerationJob,
  "id" | "request" | "slots" | "canCancel"
>[];

const lastCandidate = (job: ViewJobs[number]) =>
  job.slots.at(0)?.attempts.at(-1)?.candidate;

/** A facing that is not approved, with its own jobs, newest first. */
export function undecidedTile<
  Saved extends { jobId: string } & (
    | { state: "inReview" }
    | ({ state: "rejected" } & Rejected)
  ),
>(
  saved: Saved | undefined,
  jobs: ViewJobs,
  facing: Facing,
  reading: boolean
): JobTile | Saved {
  const waiting = saved?.state === "inReview" ? saved : undefined;
  const failed = (job: ViewJobs[number]): JobTile | Saved => {
    const [slot] = job.slots;
    return slot === undefined
      ? (saved ?? { state: "missing", facing })
      : {
          state: "failed",
          facing,
          jobId: job.id,
          slotId: slot.id,
          ...(saved?.state === "rejected" && { rejected: saved }),
        };
  };
  const active = jobs.find(({ canCancel }) => canCancel);
  if (active !== undefined && active.id !== waiting?.jobId) {
    return { state: "making", facing, jobId: active.id };
  }
  if (waiting !== undefined) {
    const source = jobs.find(({ id }) => id === waiting.jobId);
    // Its newest attempt ended without a picture.
    return source === undefined || source === active || lastCandidate(source)
      ? waiting
      : failed(source);
  }
  const [latest] = jobs;
  if (latest !== undefined && !lastCandidate(latest)) {
    return failed(latest);
  }
  // The record of a drawn picture is on its way while the records are read.
  if (reading && latest !== undefined && latest.id !== saved?.jobId) {
    return { state: "making", facing, jobId: latest.id };
  }
  return saved ?? { state: "missing", facing };
}

/**
 * An approved view always wins, then a job on its way, then the picture that
 * waits for a decision. A newer job that ended without a picture shows as
 * failed over an older rejected view.
 */
export function viewTile(
  views: Pick<CharacterViews, "characterAssetId" | "views">,
  allJobs: ViewJobs,
  facing: Facing,
  /** The saved records are being read again. */
  reading = false
): ViewTile {
  const saved = views.views.find((view) => view.facing === facing);
  if (saved?.state === "approved") {
    return saved;
  }
  return undecidedTile(
    saved,
    allJobs.filter(
      ({ request: { view } }) =>
        view?.characterAssetId === views.characterAssetId &&
        view.facing === facing
    ),
    facing,
    reading
  );
}

const diagonal = (facing: Facing) => !straightFacings.includes(facing);

/** Eight once any diagonal exists or was asked for. */
export function startingCount(
  views: {
    characterAssetId: string;
    views: readonly Pick<CharacterView, "facing">[];
  },
  jobs: ViewJobs
): DirectionCount {
  return views.views.some(({ facing }) => diagonal(facing)) ||
    jobs.some(
      ({ request }) =>
        request.view?.characterAssetId === views.characterAssetId &&
        diagonal(request.view.facing)
    )
    ? 8
    : 4;
}
