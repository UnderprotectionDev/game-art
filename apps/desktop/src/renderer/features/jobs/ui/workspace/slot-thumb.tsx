import type { GenerationJob } from "@gameartcraft/contracts";

import { useCandidateImage } from "../../../generation/ui/components/generation-stage-preview";
import { ResultCover } from "../../../tilesets/ui/components/set-cover";
import type { CoverSize } from "../../../tilesets/ui/components/set-cover";
import { isPlatformJob } from "../../../tilesets/ui/tileset-entries";
import { EffectCover } from "../../../vfx/ui/effect-cover";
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

function CandidateImage({
  ctx,
  job,
  candidate,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  candidate: Candidate;
}) {
  const image = useCandidateImage(ctx.jobs, ctx.projectId, job.id, candidate);
  return image.data === undefined ? null : <img src={image.data} alt="" />;
}

/** What a candidate looks like when it is small. */
export function CandidateThumb({
  coverSize = 32,
  ...props
}: Parameters<typeof CandidateImage>[0] & {
  /** How large a platform set's cover is. */
  coverSize?: CoverSize;
}) {
  const { ctx, job, candidate } = props;
  if (job.request.vfx && ctx.vfx) {
    return (
      <EffectCover
        vfx={ctx.vfx}
        projectId={ctx.projectId}
        jobId={job.id}
        resultId={candidate.resultId}
      >
        <CandidateImage {...props} />
      </EffectCover>
    );
  }
  if (!isPlatformJob(job)) {
    return <CandidateImage {...props} />;
  }
  return (
    ctx.tilesets && (
      <ResultCover
        tilesets={ctx.tilesets}
        projectId={ctx.projectId}
        resultId={candidate.resultId}
        size={coverSize}
      />
    )
  );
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
        <CandidateThumb ctx={ctx} job={job} candidate={candidate} />
      )}
      {(state === "running" || state === "stopping") && <Spinner />}
      {state === "waiting" && slotName(slot)}
      {glyphs[state]}
    </span>
  );
}
