import type { GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import { slotCandidate, slotName } from "../../../jobs/ui/job-view-model";
import type {
  Candidate,
  JobOpenRequest,
  Slot,
} from "../../../jobs/ui/job-view-model";
import { useCandidateImage } from "./generation-stage-preview";

interface SentJob {
  jobs: Parameters<typeof useCandidateImage>[0];
  projectId: string;
  job: GenerationJob;
}

function SentPicture({
  jobs,
  projectId,
  job,
  candidate,
  name,
}: SentJob & { candidate: Candidate; name: string }) {
  const image = useCandidateImage(jobs, projectId, job.id, candidate);
  return image.data === undefined ? (
    name
  ) : (
    <img
      src={image.data}
      alt={`Candidate ${name}`}
      className="size-full object-contain p-1.5 [image-rendering:pixelated]"
    />
  );
}

function slotText({ status }: Slot, name: string) {
  const words: Partial<Record<Slot["status"], string>> = {
    running: "Drawing…",
    failed: "Not drawn",
    preparationFailed: "Not drawn",
    cancelled: "Not sent",
    unknown: "Outcome unknown",
  };
  return words[status] ?? name;
}

/** The request the form shows is sent, so its results stand where the empty
 * places were. */
export function sentCandidates({
  jobs,
  projectId,
  job,
  submittedJobId,
  toReview,
  openJob,
}: Omit<SentJob, "job"> & {
  job: GenerationJob | undefined;
  submittedJobId: string | undefined;
  toReview: boolean;
  openJob: (id: string, mode?: JobOpenRequest["mode"]) => void;
}) {
  if (job === undefined || job.id !== submittedJobId) {
    return null;
  }
  const ready = job.slots.filter((slot) => slotCandidate(slot)).length;
  return {
    slots: job.slots.map((slot) => {
      const name = slotName(slot);
      const candidate = slotCandidate(slot);
      return {
        id: slot.id,
        content: candidate ? (
          <SentPicture
            jobs={jobs}
            projectId={projectId}
            job={job}
            candidate={candidate}
            name={name}
          />
        ) : (
          slotText(slot, name)
        ),
      };
    }),
    title: `${ready} of ${job.slots.length} ready`,
    action:
      ready > 0 ? (
        <Button
          type="button"
          variant={toReview ? "default" : "secondary"}
          size="compact"
          className="self-start"
          data-next-step={toReview ? "" : undefined}
          onClick={() => {
            openJob(job.id, "review");
          }}
        >
          Review candidates
        </Button>
      ) : undefined,
  };
}
