import type { GenerationJob } from "@gameartcraft/contracts";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";

import { ReferenceQuestions } from "../../../references/ui/components/reference-questions";
import { useCandidateRecord } from "../../../references/ui/components/reference-review";
import type { ReferenceReview } from "../../../references/ui/components/reference-review";
import type { SentStage } from "../../../references/ui/components/sent-images";
import { latestAttempt, slotCandidate } from "../job-view-model";
import type { Slot } from "../job-view-model";
import type { JobsContext } from "./types";

export interface JobImages {
  view: "candidates" | "sent";
  open: (view: JobImages["view"]) => void;
}

const item =
  "data-pressed:font-semibold text-label h-7 px-3 pb-0 leading-4 font-normal";

/** Only a job sent with pictures has anything to show under Sent images. */
export function JobImagesTabs({
  ctx,
  job,
  images,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  images: JobImages | undefined;
}) {
  if (!images || !ctx.referenceReview || !job.request.references) {
    return null;
  }
  return (
    <ToggleGroup
      aria-label="Job images"
      className="shrink-0 p-[3px]"
      value={[images.view]}
      onValueChange={([view]) => {
        if (view === "candidates" || view === "sent") {
          images.open(view);
        }
      }}
    >
      <ToggleGroupItem className={item} value="candidates">
        Candidates
      </ToggleGroupItem>
      <ToggleGroupItem className={item} value="sent">
        Sent images
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

export function useSentStage(
  review: ReferenceReview,
  projectId: string,
  slot: Slot
): SentStage {
  const record = useCandidateRecord(
    review,
    projectId,
    slotCandidate(slot)?.resultId,
    slot.status
  );
  const submitted = (latestAttempt(slot)?.turnId ?? null) !== null;
  if (slot.status === "waiting") {
    return { kind: "waiting" };
  }
  if (slot.status === "running" || slot.status === "candidateAwaitingTurn") {
    return { kind: submitted ? "working" : "waiting" };
  }
  if (slotCandidate(slot) === undefined) {
    return { kind: "ended", sent: submitted };
  }
  if (record.data?.generation) {
    return { kind: "recorded", generation: record.data.generation };
  }
  return record.isPending || record.isFetching
    ? { kind: "reading" }
    : {
        kind: "unreadable",
        retry: () => {
          void record.refetch();
        },
      };
}

interface QuestionsProps {
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
  /** Puts the Candidate beside each Reference image. */
  candidateImage?: { src?: string };
}

function JobQuestions({
  ctx,
  slot,
  review,
  references,
  resultId,
  candidateImage,
}: Omit<QuestionsProps, "job"> & {
  review: ReferenceReview;
  references: NonNullable<GenerationJob["request"]["references"]>;
  resultId: string;
}) {
  const stage = useSentStage(review, ctx.projectId, slot);
  return (
    <ReferenceQuestions
      key={resultId}
      review={review}
      projectId={ctx.projectId}
      records={ctx.generationRecords}
      resultId={resultId}
      references={references}
      generation={stage.kind === "recorded" ? stage.generation : undefined}
      locked={ctx.approved.has(resultId)}
      candidateImage={candidateImage}
    />
  );
}

/** The questions a reviewer answers before this Candidate can be approved. */
export function CandidateQuestions({ job, ...props }: QuestionsProps) {
  const { references } = job.request;
  const { referenceReview: review } = props.ctx;
  const resultId = slotCandidate(props.slot)?.resultId;
  return review && references && resultId !== undefined ? (
    <JobQuestions
      {...props}
      review={review}
      references={references}
      resultId={resultId}
    />
  ) : null;
}
