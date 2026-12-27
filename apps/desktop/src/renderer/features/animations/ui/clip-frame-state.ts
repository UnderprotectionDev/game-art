import { motionReplacement } from "@gameartcraft/contracts";
import type {
  ClipPreview,
  ClipPreviewInput,
  GenerationJob,
} from "@gameartcraft/contracts";

import { slotCandidate } from "../../jobs/ui/job-view-model";

export type ClipIdentity = Omit<ClipPreviewInput, "replacement">;

/** The playback cells each planned length fills from the four source poses. */
export const playbackPlans = {
  4: [0, 1, 2, 3],
  6: [0, 0, 1, 2, 2, 3],
  8: [0, 0, 1, 1, 2, 2, 3, 3],
} as const;

/** The playback frames one source pose fills, such as "F3–F4". */
export function poseLabel(playbackCells: readonly number[], pose: number) {
  const first = playbackCells.indexOf(pose) + 1;
  const last = playbackCells.lastIndexOf(pose) + 1;
  return first === last ? `F${first}` : `F${first}–F${last}`;
}

export function joinLabels(labels: readonly string[]) {
  return labels.length < 2
    ? (labels[0] ?? "")
    : `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`;
}

export interface PoseState {
  kind:
    | "ready"
    | "missing"
    | "marked"
    | "waiting"
    | "drawing"
    | "failed"
    | "new";
  /** The latest redraw of this pose, whatever became of it. */
  job?: GenerationJob;
}

const drawingStatuses = new Set(["running", "candidateAwaitingTurn"]);
const failedStatuses = new Set([
  "failed",
  "preparationFailed",
  "unknown",
  "candidateTurnIncomplete",
]);

export function redrawFailed(job: GenerationJob | undefined) {
  return job !== undefined && failedStatuses.has(job.slots[0]?.status ?? "");
}

/** The core takes no other redraw while this one may still have run. */
export function redrawUnresolved(job: GenerationJob) {
  const status = job.slots[0]?.status;
  return status === "unknown" || status === "candidateTurnIncomplete";
}

function poseState(
  clip: ClipPreview,
  job: GenerationJob | undefined,
  pose: number
): PoseState {
  const slot = job?.slots[0];
  const candidate =
    slot?.status === "succeeded" ? slotCandidate(slot) : undefined;
  if (
    candidate !== undefined &&
    candidate.resultId !== clip.appliedResults[pose]?.resultId &&
    candidate.resultId !== clip.rejectedResults[pose]?.resultId
  ) {
    return { kind: "new", job };
  }
  if (job?.canCancel === true) {
    return {
      kind:
        slot && drawingStatuses.has(slot.status) && !job.paused
          ? "drawing"
          : "waiting",
      job,
    };
  }
  const missing = clip.poses[pose] === null;
  // A redraw marks its pose first, so a failure stays open until it is decided.
  if (!missing && !clip.problems[pose]) {
    return { kind: "ready", job };
  }
  if (redrawFailed(job)) {
    return { kind: "failed", job };
  }
  return { kind: missing ? "missing" : "marked", job };
}

export function poseStates(
  clip: ClipPreview,
  identity: Pick<ClipIdentity, "jobId" | "resultId">,
  listing: readonly GenerationJob[]
): PoseState[] {
  return clip.poses.map((_, pose) =>
    poseState(
      clip,
      listing.find(({ request }) => {
        const target = motionReplacement(request.motion);
        return (
          target?.clipJobId === identity.jobId &&
          target.clipResultId === identity.resultId &&
          target.pose === pose
        );
      }),
      pose
    )
  );
}

export function openPoses(states: readonly PoseState[]) {
  return states.flatMap(({ kind }, pose) => (kind === "ready" ? [] : [pose]));
}

export interface ClipStatus {
  label: string;
  tone: "warning" | "info" | "danger" | "success";
}

/** What the animation list says about a clip whose frames need something. */
export function clipStatus(
  clip: ClipPreview,
  states: readonly PoseState[]
): ClipStatus | undefined {
  const find = (kind: PoseState["kind"]) => {
    const pose = states.findIndex((state) => state.kind === kind);
    return pose === -1 ? undefined : poseLabel(clip.playbackCells, pose);
  };
  const drawing = find("drawing") ?? find("waiting");
  if (drawing !== undefined) {
    return { label: `${drawing} now`, tone: "info" };
  }
  const failed = find("failed");
  if (failed !== undefined) {
    return { label: `${failed} failed`, tone: "danger" };
  }
  const ready = find("new");
  if (ready !== undefined) {
    return { label: `${ready}′ ready`, tone: "info" };
  }
  const count = openPoses(states).length;
  return count === 0
    ? undefined
    : { label: `${count} to check`, tone: "warning" };
}
