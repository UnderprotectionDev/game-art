import { motionReplacement } from "@gameartcraft/contracts";
import type { GenerationJob, JobNotice } from "@gameartcraft/contracts";
import { useEffect, useEffectEvent, useRef } from "react";

import { jobCounts, jobTitle } from "./job-view-model";

const bodyLimit = 120;

function tilesetNouns({
  content,
}: NonNullable<GenerationJob["request"]["tileset"]>) {
  return content.kind === "platform"
    ? ["tileset", "tilesets"]
    : ["texture", "textures"];
}

function noticeTitle(
  job: GenerationJob,
  approved: ReadonlySet<string>,
  setAside: ReadonlySet<string>
) {
  const { candidates, unapproved, waiting, unknown } = jobCounts(
    job,
    approved,
    setAside
  );
  const total = job.slots.length;
  const { tileset } = job.request;
  const [noun, nouns] =
    tileset === undefined ? ["image", "images"] : tilesetNouns(tileset);
  // A redrawn pose is not counted for review, but it has just arrived.
  const open =
    motionReplacement(job.request.motion) === undefined
      ? unapproved.length
      : candidates.length;
  if (waiting.length > 0) {
    return `Generation paused · ${candidates.length} of ${total} ready`;
  }
  if (candidates.length === 0) {
    // Not a failure: the request may have arrived, so don't invite a resend.
    if (unknown.length > 0) {
      return "Generation outcome unknown";
    }
    return noun === "image"
      ? "Generation finished without an image"
      : `Generation finished without a ${noun}`;
  }
  if (open === 0) {
    return "Generation finished";
  }
  if (open === total) {
    return open === 1
      ? `1 ${noun} ready to review`
      : `${open} ${nouns} ready to review`;
  }
  return `${open} of ${total} ${nouns} ready to review`;
}

/** Something is being generated, or the queue will send it without the user. */
function isWorking(job: GenerationJob) {
  return job.slots.some(
    ({ status }) =>
      status === "running" ||
      status === "candidateAwaitingTurn" ||
      (status === "waiting" && !job.paused)
  );
}

function progress(job: GenerationJob) {
  return {
    working: isWorking(job),
    cancelling: job.cancelRequested,
    attempts: job.slots.reduce((sum, slot) => sum + slot.attempts.length, 0),
    cancelled: job.slots.filter(({ status }) => status === "cancelled").length,
  };
}

const notStarted: ReturnType<typeof progress> = {
  working: false,
  cancelling: false,
  attempts: 0,
  cancelled: 0,
};

/** Reports each job of one open Project once when its work stops, also when a
 * job started and ended between two reads. Jobs from the first read are
 * history. A cancelled job stopped because the user asked, so it is not news. */
export function useJobFinish(
  projectId: string,
  jobs: GenerationJob[] | undefined,
  approved: ReadonlySet<string>,
  setAside: ReadonlySet<string>,
  notify: (notice: JobNotice) => void
) {
  const seen =
    useRef<ReadonlyMap<string, ReturnType<typeof progress>>>(undefined);
  const update = useEffectEvent((current: GenerationJob[]) => {
    const previous = seen.current;
    seen.current = new Map(current.map((job) => [job.id, progress(job)]));
    if (previous === undefined) {
      return;
    }
    for (const job of current) {
      const before = previous.get(job.id) ?? notStarted;
      const now = progress(job);
      const ended =
        !now.working && (before.working || now.attempts > before.attempts);
      if (ended && !before.cancelling && now.cancelled === before.cancelled) {
        const title = jobTitle(job);
        notify({
          projectId,
          jobId: job.id,
          title: noticeTitle(job, approved, setAside),
          body:
            title.length > bodyLimit
              ? `${title.slice(0, bodyLimit).trimEnd()}…`
              : title,
        });
      }
    }
  });
  useEffect(() => {
    if (jobs !== undefined) {
      update(jobs);
    }
  }, [jobs]);
}
