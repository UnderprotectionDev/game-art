import type { ApplyPixelGridInput } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { ReactNode } from "react";

import { useCandidateImage } from "../../../generation/ui/components/generation-stage-preview";
import type { ReferenceReview } from "../../../references/ui/components/reference-review";
import { SentImages } from "../../../references/ui/components/sent-images";
import {
  artTypeLabel,
  awaitsHdResize,
  pixelTarget,
  shortCandidateId,
  shortJobId,
  slotCandidate,
  slotExplanation,
  slotName,
  targetLabel,
} from "../job-view-model";
import type { Candidate } from "../job-view-model";
import {
  CandidateQuestions,
  JobImagesTabs,
  useSentStage,
} from "./candidate-questions";
import {
  ApprovalButton,
  previewApproval,
  useRememberPreview,
} from "./candidate-review";
import type { ReviewProps } from "./candidate-review";
import { InspectorShell, OpenInEditor, SlotFacts } from "./inspector";
import { JobBanners, PersistenceAlert } from "./job-detail";
import { SlotTray } from "./job-stage";
import { usePreparedPreview } from "./prepared-preview";

const approveLabel = "Approve new Asset";

function SentInspector({
  props: { ctx, job, slot },
  candidate,
  image,
  approval,
}: {
  props: ReviewProps;
  candidate: Candidate;
  image: { src?: string; isError: boolean; retry: () => void };
  approval: ReactNode;
}) {
  const label = shortCandidateId(candidate);
  return (
    <InspectorShell
      comparing
      title={job.slots.length > 1 ? `${slotName(slot)} · ${label}` : label}
      note={`Attempt ${slot.attempts.length}`}
      actions={approval}
    >
      <div className="rounded-card border-workbench-border bg-workbench-preview grid h-60 shrink-0 place-items-center overflow-hidden border">
        {image.src !== undefined && (
          <img
            src={image.src}
            alt={`Candidate ${label}`}
            className="size-[204.8px] object-contain [image-rendering:pixelated]"
          />
        )}
        {image.src === undefined && !image.isError && (
          <output className="text-data text-workbench-muted-text">
            Preparing…
          </output>
        )}
        {image.src === undefined && image.isError && (
          <div role="alert" className="grid justify-items-center gap-2.5">
            <p className="text-data text-workbench-danger-soft">
              This Candidate can’t be shown.
            </p>
            <Button
              type="button"
              variant="secondary"
              size="compact"
              onClick={() => {
                image.retry();
              }}
            >
              Retry preview
            </Button>
          </div>
        )}
      </div>
      <CandidateQuestions ctx={ctx} job={job} slot={slot} />
    </InspectorShell>
  );
}

function PreparedCandidate({
  props,
  candidate,
  target,
}: {
  props: ReviewProps;
  candidate: Candidate;
  target: ApplyPixelGridInput["targetSize"];
}) {
  const { ctx, slot } = props;
  const { preview, request, query } = usePreparedPreview(
    ctx,
    candidate,
    target
  );
  useRememberPreview(ctx, candidate.resultId, request, preview?.targetSha256);
  return (
    <SentInspector
      props={props}
      candidate={candidate}
      image={{
        src: preview?.targetPng,
        isError: query.isError,
        retry: () => {
          void query.refetch();
        },
      }}
      approval={
        <ApprovalButton
          props={props}
          slot={slot}
          candidate={candidate}
          label={approveLabel}
          selection={preview && request ? { request, preview } : undefined}
          context={previewApproval(target, query)}
        />
      }
    />
  );
}

function SourceCandidate({
  props,
  candidate,
}: {
  props: ReviewProps;
  candidate: Candidate;
}) {
  const { ctx, job, slot } = props;
  const image = useCandidateImage(ctx.jobs, ctx.projectId, job.id, candidate);
  const needsResize = awaitsHdResize(job, candidate);
  return (
    <SentInspector
      props={props}
      candidate={candidate}
      image={{
        src: image.data,
        isError: image.isError,
        retry: () => {
          void image.refetch();
        },
      }}
      approval={
        <>
          <ApprovalButton
            props={props}
            slot={slot}
            candidate={candidate}
            label={approveLabel}
            png={needsResize ? undefined : image.data}
          />
          {needsResize && (
            <>
              <OpenInEditor
                ctx={ctx}
                job={job}
                slot={slot}
                candidate={candidate}
              />
              <p>Prepare the HD delivery in the Editor first.</p>
            </>
          )}
        </>
      }
    />
  );
}

function SelectedCandidate({ props }: { props: ReviewProps }) {
  const { ctx, job, slot } = props;
  const candidate = slotCandidate(slot);
  const target = pixelTarget(job);
  if (candidate === undefined) {
    return (
      <InspectorShell
        comparing
        title={slotName(slot)}
        note={
          slot.attempts.length > 0
            ? `Attempt ${slot.attempts.length}`
            : undefined
        }
      >
        <SlotFacts ctx={ctx} slot={slot} />
        <p className="jobs-inspector-text">
          {slotExplanation(slot, job, ctx.approved)}
        </p>
      </InspectorShell>
    );
  }
  return target === undefined ? (
    <SourceCandidate
      key={candidate.resultId}
      props={props}
      candidate={candidate}
    />
  ) : (
    <PreparedCandidate
      key={candidate.resultId}
      props={props}
      candidate={candidate}
      target={target}
    />
  );
}

/** Which pictures the job sent, and which of them Codex says it used. */
export function SentImagesReview({
  review,
  references,
  ...props
}: Omit<ReviewProps, "review"> & {
  review: ReferenceReview;
  references: Parameters<typeof SentImages>[0]["references"];
}) {
  const { ctx, job, counts, slot, images, selectSlot, back } = props;
  const stage = useSentStage(review, ctx.projectId, slot);
  return (
    <>
      <section
        className="flex min-h-0 min-w-0 flex-col gap-[22px] overflow-auto px-[30px] py-[18px]"
        aria-label="Sent images"
      >
        <JobBanners {...props} />
        <header className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-caption text-workbench-label-text flex items-center gap-1.5 font-mono leading-[17px]">
              <Button
                type="button"
                variant="ghost"
                className="jobs-breadcrumb"
                onClick={back}
              >
                ‹ Jobs
              </Button>
              <span className="jobs-breadcrumb-divider" aria-hidden="true">
                /
              </span>
              {[shortJobId(job), artTypeLabel(job), targetLabel(job)]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <h2 className="text-heading-compact leading-7">
              Sent and confirmed images
            </h2>
          </div>
          <JobImagesTabs ctx={ctx} job={job} images={images} />
        </header>
        <PersistenceAlert job={job} />
        <SentImages
          review={review}
          projectId={ctx.projectId}
          records={ctx.generationRecords}
          references={references}
          stage={stage}
        />
        {job.slots.length > 1 && (
          <SlotTray
            ctx={ctx}
            job={job}
            counts={counts}
            selectedSlotId={slot.id}
            review
            onSelect={selectSlot}
          />
        )}
      </section>
      <SelectedCandidate props={{ ...props, review: "single" }} />
    </>
  );
}
