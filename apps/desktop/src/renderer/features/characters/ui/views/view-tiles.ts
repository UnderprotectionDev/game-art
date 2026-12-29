import type {
  CharacterView,
  CharacterViews,
  Facing,
  GenerationJob,
} from "@gameartcraft/contracts";

import { straightFacings } from "./view-words";
import type { DirectionCount } from "./view-words";

/** What the grid shows for one facing: the saved view, or a job on its way. */
export type ViewTile =
  | { state: "missing"; facing: Facing }
  | { state: "making"; facing: Facing; jobId: string }
  | { state: "failed"; facing: Facing; jobId: string; slotId: string }
  | CharacterView;

export type ViewJobs = readonly Pick<
  GenerationJob,
  "id" | "request" | "slots" | "canCancel"
>[];

function latestJob(jobs: ViewJobs, characterAssetId: string, facing: Facing) {
  // Jobs are listed newest first.
  return jobs.find(
    ({ request }) =>
      request.view?.characterAssetId === characterAssetId &&
      request.view.facing === facing
  );
}

/**
 * An approved view always wins. A newer job replaces an older rejected one,
 * and a finished job is only known through its saved record. A finished job
 * without a readable record failed.
 */
export function viewTile(
  views: Pick<CharacterViews, "characterAssetId" | "views">,
  jobs: ViewJobs,
  facing: Facing,
  /** The saved records are being read again. */
  reading = false
): ViewTile {
  const saved = views.views.find((view) => view.facing === facing);
  if (saved?.state === "approved") {
    return saved;
  }
  const job = latestJob(jobs, views.characterAssetId, facing);
  const [slot] = job?.slots ?? [];
  if (job === undefined || slot === undefined || saved?.jobId === job.id) {
    return saved ?? { state: "missing", facing };
  }
  const drawn = slot.attempts.some((attempt) => attempt.candidate);
  // The record of a drawn picture is on its way while the records are read.
  return job.canCancel || (drawn && reading)
    ? { state: "making", facing, jobId: job.id }
    : { state: "failed", facing, jobId: job.id, slotId: slot.id };
}

const diagonal = (facing: Facing) => !straightFacings.includes(facing);

/** Eight once any diagonal exists or was asked for. */
export function startingCount(
  views: Pick<CharacterViews, "characterAssetId" | "views">,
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
