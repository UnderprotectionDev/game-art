import { jobErrors } from "@gameartcraft/contracts";
import type {
  ApplyPixelGridInput,
  CodexDiagnosis,
  GenerationJob,
  Project,
} from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@gameartcraft/ui/components/card";
import { PreviewWell } from "@gameartcraft/ui/components/preview-well";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { CandidateComparison } from "../../candidates/ui/candidate-comparison";
import type { PreparedSelection } from "../../candidates/ui/candidate-comparison";
import { GenerationStage } from "../../generation/ui/components/generation-stage";
import { GenerateForm } from "../../generation/ui/forms/generate-form";
import {
  allowsGeneration,
  generationAvailability,
} from "../../generation/ui/generation-availability";
import { CancelJob } from "./cancel-job";
import { RetrySlotAction } from "./retry-slot";
import { UsageLimitNotice } from "./usage-limit-notice";

type Slot = GenerationJob["slots"][number];
type Candidate = NonNullable<Slot["attempts"][number]["candidate"]>;
type JobsQueryUtils = CoreQueryUtils["jobs"];
type ReviewEditing = Pick<CoreQueryUtils["editing"], "previewPixelGrid">;
type RenderCandidateTools = (
  candidate: Candidate,
  target: ApplyPixelGridInput["targetSize"] | undefined,
  selection?: PreparedSelection & {
    jobId: string;
    slotId: string;
    attemptId: string;
  },
  variantReferenceRevisionId?: string,
  hd?: boolean
) => ReactNode;
type RenderCandidateApproval = (
  candidate: Candidate,
  selection: PreparedSelection | undefined,
  incompleteTurn: boolean,
  png?: string,
  variantReferenceRevisionId?: string
) => ReactNode;
const labels: Record<Slot["status"], string> = {
  waiting: "Waiting",
  running: "Running",
  candidateAwaitingTurn: "Verified candidate / waiting for turn",
  succeeded: "Succeeded",
  candidateTurnIncomplete: "Candidate available / turn incomplete",
  preparationFailed: "Source saved / preparation incomplete",
  failed: "Failed",
  unknown: "Unknown outcome",
  cancelled: "Cancelled",
};
const preparationLabels: Record<
  NonNullable<Slot["attempts"][number]["preparation"]>,
  string
> = {
  pending: "Palette Lock pending",
  locked: "Palette Lock applied",
  processingLimit: "Palette Lock processing budget exceeded; Source retained",
  cancelled: "Palette Lock cancelled; Source retained",
  failed: "Palette Lock failed; Source retained",
  interrupted: "Palette Lock interrupted; Source retained",
};
function slotDetails(slot: Slot) {
  const attempt = slot.attempts.at(-1);
  if (attempt?.terminal === "completed" && slot.status === "failed") {
    return attempt.artifactInvalid
      ? "Turn completed / invalid PNG"
      : "Turn completed / PNG unavailable";
  }
  if (attempt?.terminal === "toolUnavailable") {
    return "Image tool unavailable";
  }
  if (attempt?.terminal === "usageLimit") {
    return "Usage limit reached";
  }
  return labels[slot.status];
}
function Preview({
  jobs,
  projectId,
  jobId,
  candidate,
  preparation,
  renderApproval,
}: {
  jobs: JobsQueryUtils;
  projectId: string;
  jobId: string;
  candidate: Candidate;
  preparation?: Slot["attempts"][number]["preparation"];
  renderApproval?: (png: string) => ReactNode;
}) {
  const sourceOnly = preparation !== undefined && preparation !== "locked";
  const preview = useQuery(
    jobs.preview.queryOptions({
      input: { projectId, jobId, resultId: candidate.resultId },
      retry: false,
      networkMode: "always",
      staleTime: Number.POSITIVE_INFINITY,
      refetchOnMount: renderApproval === undefined ? true : "always",
    })
  );
  return (
    <figure className="min-w-0 space-y-2">
      {preview.data !== undefined && (
        <PreviewWell
          src={preview.data}
          alt={sourceOnly ? "Verified Source" : "Verified candidate"}
        />
      )}
      {preview.data !== undefined && preparation === "locked" && (
        <p className="text-caption">Palette Lock verified</p>
      )}
      {preview.isError && (
        <p role="alert">
          {sourceOnly ? "Source" : "Candidate"} preview unavailable. The saved
          record has not been changed.
        </p>
      )}
      {preview.isFetchedAfterMount &&
        preview.isSuccess &&
        renderApproval?.(preview.data)}
      <figcaption className="text-caption text-workbench-muted-text">
        {candidate.width} × {candidate.height} ·{" "}
        {sourceOnly
          ? "Original Source saved; not Palette Locked"
          : "Candidate available for review"}
      </figcaption>
    </figure>
  );
}

function directApproval(
  recorded: Slot["attempts"][number],
  target: ApplyPixelGridInput["targetSize"] | null | undefined,
  renderCandidateApproval?: RenderCandidateApproval,
  variantReferenceRevisionId?: string
): ((png: string) => ReactNode) | undefined {
  const { candidate, preparation, terminal } = recorded;
  if (
    target !== null ||
    candidate === null ||
    (preparation !== undefined && preparation !== "locked")
  ) {
    return undefined;
  }
  return (png): ReactNode =>
    renderCandidateApproval?.(
      candidate,
      undefined,
      terminal !== "completed",
      png,
      variantReferenceRevisionId
    );
}

function JobDetail({
  job,
  jobs,
  projectId,
  canGenerate,
  renderCandidateTools,
  renderCandidateApproval,
  editing,
}: {
  job: GenerationJob;
  jobs: JobsQueryUtils;
  projectId: string;
  canGenerate: boolean;
  renderCandidateTools?: RenderCandidateTools;
  renderCandidateApproval?: RenderCandidateApproval;
  editing: ReviewEditing;
}) {
  const review = useCreateStore<{
    comparing: boolean;
    selected: string | null;
  }>({ comparing: false, selected: null });
  const { comparing, selected } = useSelector(review);
  // Explicit Revision reference generation creates a Variant. A Style
  // Profile's reference alone is art direction, not independent Variant intent.
  const variantReferenceRevisionId = job.request.referenceRevisionId;
  const hd = job.request.settings?.artType === "hd";
  const hdTarget = hd ? job.request.settings?.targetSize : null;
  const target =
    job.request.settings?.artType === "pixelArt"
      ? job.request.settings.targetSize
      : null;
  return (
    <article
      id={`generation-job-${job.id}`}
      tabIndex={-1}
      className="border-workbench-divider space-y-4 border-t pt-4"
    >
      <div className="space-y-1">
        <h3 className="text-subhead leading-6 wrap-break-word">
          {job.request.prompt}
        </h3>
        <p className="text-caption text-workbench-muted-text font-mono break-all">
          {job.id}
        </p>
      </div>
      <div className="bg-workbench-strip rounded-card flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <p className="text-label">
          {job.verifiedCount}/{job.slots.length} candidates ready ·{" "}
          {job.succeededCount}/{job.slots.length} successful
        </p>
        {job.artDirection?.profile && (
          <Badge variant="outline">
            Style Profile: {job.artDirection.profile.name}
          </Badge>
        )}
        {job.artDirection?.palette && (
          <Badge variant="outline">
            {job.artDirection.palette.name} ·{" "}
            {job.artDirection.paletteLock
              ? "Palette Lock requested"
              : "Palette intent"}
          </Badge>
        )}
        {job.request.settings?.targetSize && (
          <Badge variant="outline">
            Target {job.request.settings.targetSize.width} ×{" "}
            {job.request.settings.targetSize.height}
          </Badge>
        )}
      </div>
      {job.persistenceFailure && (
        <p role="alert" className="break-all">
          {jobErrors[job.persistenceFailure.error].message} Job {job.id} · Slot{" "}
          {job.persistenceFailure.slotId ?? "unknown"} · Attempt{" "}
          {job.persistenceFailure.attemptId ?? "unknown"}. Cancel job to
          reconcile before retrying.
        </p>
      )}
      {job.canCancel && (
        <CancelJob
          jobs={jobs}
          projectId={projectId}
          jobId={job.id}
          requested={job.cancelRequested}
        />
      )}
      {target !== null && (
        <Button
          type="button"
          variant="secondary"
          aria-expanded={comparing}
          disabled={job.verifiedCount === 0}
          onClick={() => {
            review.setState((state) => ({
              comparing: !state.comparing,
              selected: null,
            }));
          }}
        >
          {comparing ? "Close target comparison" : "Compare at target size"}
        </Button>
      )}
      <ol className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,205px),1fr))] gap-3">
        {job.slots.map((slot) => {
          const attempt = slot.attempts.at(-1);
          return (
            <li
              key={slot.id}
              className="rounded-card bg-workbench-strip border-workbench-divider min-w-0 space-y-3 border p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <strong>Slot {slot.ordinal}</strong>
                <Badge
                  variant={slot.status === "succeeded" ? "success" : "outline"}
                >
                  {slotDetails(slot)}
                </Badge>
              </div>
              {slot.attempts.map((recorded) => (
                <div key={recorded.id} className="space-y-1">
                  <p className="text-caption text-workbench-muted-text font-mono break-all">
                    Attempt {recorded.id} · Turn:{" "}
                    {recorded.terminal ?? "pending"}
                  </p>
                  {recorded.cleanupReason && (
                    <p className="text-caption">
                      {recorded.cleanupReason === "timeout"
                        ? "Turn timed out"
                        : "Cancellation requested"}
                    </p>
                  )}
                  {recorded.preparation && (
                    <p className="text-caption">
                      {preparationLabels[recorded.preparation]}
                    </p>
                  )}
                  {recorded.candidate &&
                  comparing &&
                  target !== null &&
                  (recorded.preparation === undefined ||
                    recorded.preparation === "locked") ? (
                    <CandidateComparison
                      key={`${recorded.candidate.resultId}:${recorded.candidate.sha256}`}
                      editing={editing}
                      context={JSON.stringify([
                        projectId,
                        job.id,
                        slot.id,
                        recorded.id,
                      ])}
                      candidate={recorded.candidate}
                      request={{
                        projectId,
                        resultId: recorded.candidate.resultId,
                        targetSize: target,
                        manualGrid: null,
                        fit: "pad",
                        paletteId: null,
                        alphaThreshold: null,
                      }}
                      selected={selected}
                      renderSelected={(selection): ReactNode => (
                        <>
                          {renderCandidateApproval?.(
                            selection.preview.inputCandidate,
                            selection,
                            recorded.terminal !== "completed",
                            undefined,
                            variantReferenceRevisionId
                          )}
                          {recorded.terminal &&
                            renderCandidateTools?.(
                              selection.preview.inputCandidate,
                              selection.request.targetSize,
                              {
                                ...selection,
                                jobId: job.id,
                                slotId: slot.id,
                                attemptId: recorded.id,
                              },
                              variantReferenceRevisionId
                            )}
                        </>
                      )}
                      onSelect={(identity) => {
                        review.setState((state) => ({
                          ...state,
                          selected: identity,
                        }));
                      }}
                    />
                  ) : (
                    recorded.candidate && (
                      <Preview
                        jobs={jobs}
                        projectId={projectId}
                        jobId={job.id}
                        candidate={recorded.candidate}
                        preparation={recorded.preparation}
                        renderApproval={directApproval(
                          recorded,
                          hdTarget ?? target,
                          renderCandidateApproval,
                          variantReferenceRevisionId
                        )}
                      />
                    )
                  )}
                  {!comparing &&
                    recorded.candidate &&
                    recorded.terminal &&
                    recorded.preparation !== "pending" &&
                    renderCandidateTools?.(
                      recorded.candidate,
                      job.request.settings?.targetSize ?? undefined,
                      undefined,
                      variantReferenceRevisionId,
                      hd
                    )}
                </div>
              ))}
              {slot.retryEligible && attempt && (
                <RetrySlotAction
                  key={attempt.id}
                  jobs={jobs}
                  input={{
                    projectId,
                    jobId: job.id,
                    slotId: slot.id,
                    attemptId: attempt.id,
                  }}
                  slot={slot}
                  canGenerate={canGenerate && !job.cancelRequested}
                />
              )}
            </li>
          );
        })}
      </ol>
    </article>
  );
}

const emptyGenerationRecords: Project["generationRecords"] = [];

function focusJob(id: string) {
  const job = document.querySelector<HTMLElement>(`#generation-job-${id}`);
  if (job) {
    job.focus({ preventScroll: true });
    job.scrollIntoView?.({ block: "start" });
  }
}

export function JobQueue({
  jobs,
  catalog,
  styles,
  projectId,
  diagnosis,
  generationRecords = emptyGenerationRecords,
  view,
  openJob,
  openConnection,
  reviewRequest,
  editLaunch,
  renderCandidateTools,
  renderCandidateApproval,
  editing,
}: {
  jobs: JobsQueryUtils;
  catalog?: Pick<CoreQueryUtils["library"], "list">;
  styles: Pick<CoreQueryUtils["styles"], "getStyleProfile" | "listPalettes">;
  projectId: string;
  diagnosis: CodexDiagnosis | undefined;
  view: "generate" | "jobs";
  openJob?: (jobId: string) => void;
  openConnection?: () => void;
  reviewRequest?: { jobId: string };
  editLaunch?: { revisionId: string };
  generationRecords?: Project["generationRecords"];
  editing: ReviewEditing;
  renderCandidateTools?: RenderCandidateTools;
  renderCandidateApproval?: RenderCandidateApproval;
}) {
  const availability = generationAvailability(diagnosis);
  const canGenerate = allowsGeneration(diagnosis);
  const usage = useQuery(
    jobs.usageLimit.queryOptions({
      networkMode: "always",
      retry: false,
      refetchInterval: 500,
    })
  );
  const generationAllowed =
    canGenerate && usage.data?.state === "available" && !usage.isError;
  const listing = useQuery(
    jobs.list.queryOptions({
      input: { projectId },
      networkMode: "always",
      retry: false,
      refetchInterval: 500,
    })
  );
  const queue = useRef<HTMLDivElement>(null);
  const openedReview = useRef<typeof reviewRequest>(undefined);
  const reviewJobId = listing.data?.find(
    (job) => job.id === reviewRequest?.jobId
  )?.id;
  useEffect(() => {
    if (view !== "jobs") {
      return;
    }
    // Review candidates targets a job once. Tab navigation opens the queue.
    if (reviewRequest === undefined || openedReview.current === reviewRequest) {
      queue.current?.scrollIntoView?.({ block: "start" });
    } else if (reviewJobId !== undefined) {
      focusJob(reviewJobId);
      openedReview.current = reviewRequest;
    }
  }, [view, reviewRequest, reviewJobId]);
  const jobList = listing.data ?? [];
  const reviewJob = openJob ?? focusJob;
  const queries = useQueryClient();
  // The journal signals a refresh when a result is published. Gallery content
  // still comes from portable records, even when this journal has no jobs.
  const published = listing.data
    ?.flatMap((job) =>
      job.slots.flatMap((slot) =>
        slot.attempts.flatMap((attempt) =>
          attempt.candidate ? [attempt.candidate.resultId] : []
        )
      )
    )
    .toSorted()
    .join(",");
  useEffect(() => {
    if (catalog && published !== undefined && published !== "") {
      void queries.invalidateQueries({
        queryKey: catalog.list.queryKey({ input: { projectId } }),
      });
    }
  }, [catalog, projectId, published, queries]);
  return (
    <div className="composer-workspace" data-view={view}>
      <UsageLimitNotice
        jobs={jobs}
        projectId={projectId}
        status={usage.data}
        canGenerate={canGenerate}
      />
      <div className="composer-surface" hidden={view === "jobs"}>
        <GenerateForm
          editLaunch={editLaunch}
          jobs={jobs}
          styles={styles}
          projectId={projectId}
          canGenerate={generationAllowed}
          generationRecords={generationRecords}
          availability={availability}
          listing={jobList}
          openJob={reviewJob}
          openConnection={openConnection}
          usageError={usage.isError}
          renderStage={(draft, accepted) => (
            <GenerationStage
              draft={draft}
              job={
                draft.mode === "edit"
                  ? accepted
                  : (jobList.find(
                      (item) => item.request.editRevisionId === undefined
                    ) ?? accepted)
              }
              listing={jobList}
              jobs={jobs}
              editing={editing}
              projectId={projectId}
              availability={availability}
              canGenerate={generationAllowed}
              openJob={reviewJob}
              openConnection={openConnection}
              listingError={listing.isError}
              generationRecords={generationRecords}
            />
          )}
        />
      </div>
      <Card
        ref={queue}
        className="composer-jobs min-w-0"
        hidden={view === "generate"}
      >
        <CardHeader>
          <CardTitle>
            <h2>Generation Jobs</h2>
          </CardTitle>
          <CardDescription>
            Compare Candidates and track each attempt independently.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {listing.isError && (
            <p role="alert">Generation job journal unavailable.</p>
          )}
          {listing.isPending && <output>Loading jobs…</output>}
          {listing.data?.length === 0 && (
            <div className="border-workbench-divider rounded-card text-workbench-muted-text space-y-1 border border-dashed p-5 text-center">
              <p className="text-label text-workbench-text">
                No generation jobs yet.
              </p>
              <p className="text-caption">
                Your candidates and generation progress will appear here.
              </p>
            </div>
          )}
          {listing.data?.map((job) => (
            <JobDetail
              key={job.id}
              job={job}
              jobs={jobs}
              editing={editing}
              projectId={projectId}
              canGenerate={generationAllowed}
              renderCandidateTools={renderCandidateTools}
              renderCandidateApproval={renderCandidateApproval}
            />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
