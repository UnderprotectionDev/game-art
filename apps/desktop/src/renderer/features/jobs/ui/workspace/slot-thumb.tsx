import type { GenerationJob } from "@gameartcraft/contracts";

import { useCandidateImage } from "../../../generation/ui/components/generation-stage-preview";
import { pngInvalid, slotCandidate, slotName } from "../job-view-model";
import type { Candidate, Slot } from "../job-view-model";
import type { JobsContext } from "./types";

/** The visual state every slot mark shares: rail, tray, inspector lists. */
export function thumbState(job: GenerationJob, slot: Slot, paused: boolean) {
  if (slotCandidate(slot) !== undefined) {
    return "image";
  }
  switch (slot.status) {
    case "running": {
      return job.cancelRequested ? "stopping" : "running";
    }
    case "waiting": {
      return paused || job.paused ? "paused" : "waiting";
    }
    case "unknown": {
      return "unknown";
    }
    case "cancelled": {
      return "cancelled";
    }
    case "candidateAwaitingTurn":
    case "candidateTurnIncomplete":
    case "failed":
    case "preparationFailed":
    case "succeeded": {
      return pngInvalid(slot) ? "invalid" : "failed";
    }
    default: {
      return pngInvalid(slot) ? "invalid" : "failed";
    }
  }
}

export function Spinner() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="jobs-spinner">
      <circle cx="8" cy="8" r="6" />
      <path d="M8 2a6 6 0 0 1 6 6" />
    </svg>
  );
}

const glyphs: Record<string, string> = {
  paused: "⏸",
  failed: "×",
  invalid: "!",
  unknown: "?",
};

export function CandidateThumb({
  ctx,
  jobId,
  candidate,
}: {
  ctx: JobsContext;
  jobId: string;
  candidate: Candidate;
}) {
  const image = useCandidateImage(ctx.jobs, ctx.projectId, jobId, candidate);
  return image.data === undefined ? null : <img src={image.data} alt="" />;
}

/** One slot's mark: its checked PNG, or the glyph for why there is none. */
export function SlotThumb({
  ctx,
  job,
  slot,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
}) {
  const state = thumbState(job, slot, ctx.paused);
  const candidate = slotCandidate(slot);
  let dot: string | undefined;
  const aside =
    candidate !== undefined &&
    !ctx.approved.has(candidate.resultId) &&
    ctx.setAside.has(candidate.resultId);
  if (candidate && !aside && !ctx.approved.has(candidate.resultId)) {
    dot = "success";
    if (slot.status === "candidateAwaitingTurn") {
      dot = "review";
    } else if (slot.status !== "succeeded") {
      dot = "warning";
    }
  }
  return (
    <span
      className="jobs-thumb"
      data-state={state}
      data-dot={dot}
      data-aside={aside || undefined}
    >
      {candidate && (
        <CandidateThumb ctx={ctx} jobId={job.id} candidate={candidate} />
      )}
      {(state === "running" || state === "stopping") && <Spinner />}
      {state === "waiting" && slotName(slot)}
      {glyphs[state]}
    </span>
  );
}
