import { targetSizeSchema } from "@gameartcraft/contracts";
import type {
  Candidate,
  GenerationJob,
  UsageLimit,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/react-store";
import { useEffect, useEffectEvent } from "react";

import { ClipReview } from "../../../animations/ui/clip-review";
import { referenceDisplayName } from "../../../styles/ui/profile-reference";
import {
  canApprove,
  candidateName,
  jobCounts,
  jobTitle,
  latestAttempt,
  nextUnapprovedSlot,
  pixelTarget,
  shortCandidateId,
  shortJobId,
  slotCandidate,
  slotName,
} from "../job-view-model";
import type { JobOpenRequest, Slot } from "../job-view-model";
import { CompareReview, GridReview, HdReview } from "./candidate-review";
import type { ReviewProps } from "./candidate-review";
import { UsageBanner } from "./job-banner";
import { FocusHeader, JobDetail, PersistenceAlert } from "./job-detail";
import type { DetailProps } from "./job-detail";
import type { StageView } from "./job-stage";
import { JobsOverview } from "./jobs-overview";
import { JobsRail } from "./jobs-rail";
import type { JobFilter, RailEntry } from "./jobs-rail";
import { comparePage } from "./review-reference";
import type { EditorRequest, JobsContext } from "./types";

interface WorkspaceState {
  jobId: string | null;
  savedClipResultId?: string;
  slotId: string | null;
  mode: "detail" | "review";
  review: Parameters<DetailProps["openReview"]>[0];
  filter: JobFilter;
  page: number;
  attemptId?: string;
  /** The full-surface image editor opened from a slot, if any. */
  editor?: EditorRequest & { input: Candidate };
  /** The slot whose approval panel opens next. Taken back once it opens, and
   * dropped by any other navigation so a panel never opens on its own. */
  approvalSlotId?: string;
  consumedRequest?: JobOpenRequest;
}

const initialState: WorkspaceState = {
  jobId: null,
  slotId: null,
  mode: "detail",
  review: "single",
  filter: "active",
  page: 0,
};

/** The slot a job opens on when none is chosen: the newest checked PNG,
 * otherwise the first slot that needs a decision, otherwise the first. */
function defaultSlot(job: GenerationJob): Slot | undefined {
  const candidates = job.slots.filter((slot) => slotCandidate(slot));
  return (
    candidates.at(-1) ??
    job.slots.find((slot) =>
      ["failed", "preparationFailed", "unknown"].includes(slot.status)
    ) ??
    job.slots.find((slot) => slot.status === "running") ??
    job.slots[0]
  );
}

function reviewJob(original: GenerationJob, state: WorkspaceState) {
  // Keep the journal and rail live while reviewing an earlier verified attempt.
  return state.mode === "review" && state.attemptId !== undefined
    ? {
        ...original,
        slots: original.slots.map((slot) => {
          const index = slot.attempts.findIndex(
            (attempt) => attempt.id === state.attemptId
          );
          if (index === -1) {
            return slot;
          }
          return {
            ...slot,
            attempts: slot.attempts.slice(0, index + 1),
            retryEligible: false,
            status: "candidateTurnIncomplete" as const,
          };
        }),
      }
    : original;
}

/** The requested Slot, or the first approvable one when it cannot be approved. */
function reviewableSlot(
  job: GenerationJob,
  counts: ReturnType<typeof jobCounts>,
  fallback: Slot,
  requestedId: string | null | undefined
) {
  const chosen =
    job.slots.find((candidate) => candidate.id === requestedId) ?? fallback;
  if (canApprove(chosen)) {
    return chosen;
  }
  return (
    counts.unapproved.find((candidate) => canApprove(candidate)) ??
    counts.candidates.find((candidate) => canApprove(candidate)) ??
    chosen
  );
}

function waitingSummary(all: RailEntry[], usage: UsageLimit | undefined) {
  const entries =
    usage?.state === "available" ? all.filter(({ job }) => job.paused) : all;
  const waitingJob = entries.find(({ counts }) => counts.waiting.length > 0);
  return {
    count: entries.reduce(
      (total, { counts }) => total + counts.waiting.length,
      0
    ),
    job: waitingJob?.job,
  };
}

function JobsEditor({
  ctx,
  job,
  request,
  onBack,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  request: NonNullable<WorkspaceState["editor"]>;
  onBack: () => void;
}) {
  const slot = job.slots.find((candidate) => candidate.id === request.slotId);
  const attempt = slot === undefined ? undefined : latestAttempt(slot);
  if (slot === undefined || attempt === undefined) {
    return null;
  }
  const { candidate, input, selection } = request;
  const label = shortCandidateId(input);
  const editRevision = job.request.editRevisionId;
  const parent =
    editRevision === undefined
      ? undefined
      : ctx.generationRecords?.find(
          (entry) => entry.approvedRevision?.revisionId === editRevision
        );
  const origin =
    input.resultId === candidate.resultId
      ? "AI Candidate"
      : "Prepared Candidate";
  return (
    <div className="jobs-editor-surface">
      {ctx.renderCandidateTools?.(
        input,
        selection?.request.targetSize ??
          job.request.settings?.targetSize ??
          undefined,
        {
          breadcrumb: `Jobs › ${shortJobId(job)} ${jobTitle(job)} › ${slotName(slot)}`,
          title: `Edit ${label}`,
          subtitle:
            parent === undefined
              ? origin
              : `${origin} · Edit of ${referenceDisplayName(parent)}`,
          inputLabel: label,
          onBack,
        },
        selection && {
          ...selection,
          jobId: job.id,
          slotId: slot.id,
          attemptId: attempt.id,
        },
        job.request.referenceRevisionId,
        job.request.settings?.artType === "hd",
        candidateName(job, slot)
      )}
    </div>
  );
}

function reviewApproval(
  store: Store<WorkspaceState>,
  slot: Slot,
  next: Slot | undefined,
  selectSlot: (slotId: string, approvalSlotId: string) => void
): ReviewProps["approval"] {
  return {
    openRequested: store.state.approvalSlotId === slot.id,
    onOpened: () => {
      store.setState((current) => ({ ...current, approvalSlotId: undefined }));
    },
    onNextCandidate:
      next &&
      (() => {
        selectSlot(next.id, next.id);
      }),
  };
}

/** `off`: the journal notice already says why there is no list. */
export type ListingState = "ready" | "loading" | "failed" | "off";

function ListingStatus({ state }: { state: ListingState }) {
  if (state === "failed") {
    return (
      <p role="alert" className="jobs-alert">
        Generation job journal unavailable.
      </p>
    );
  }
  return state === "loading" ? (
    <output className="jobs-loading">Loading jobs…</output>
  ) : null;
}

function requestedMode(
  request: JobOpenRequest,
  job: GenerationJob | undefined,
  slot: Slot | undefined
) {
  return slot !== undefined ||
    (request.mode === "review" && job?.request.motion !== undefined)
    ? "review"
    : "detail";
}

function CandidateReviewSurface({
  review,
  sourceOnly,
  adjustGrid,
  listing,
}: {
  review: ReviewProps;
  sourceOnly: boolean;
  adjustGrid: boolean;
  listing: GenerationJob[];
}) {
  const { back, ctx, job, slot } = review;
  const candidate = slotCandidate(slot);
  const { motion } = job.request;
  const target = typeof motion === "object" ? motion.replacement : undefined;
  const resultId = target?.clipResultId ?? candidate?.resultId;
  if (motion !== undefined && resultId !== undefined) {
    return (
      <section
        className="jobs-focus clip-review-focus"
        aria-label="Clip candidate review"
      >
        <FocusHeader
          job={job}
          meta={target ? "Replacement" : "Clip candidate"}
          title={job.request.prompt}
          back={back}
        />
        <PersistenceAlert job={job} />
        <ClipReview
          ctx={ctx}
          jobId={target?.clipJobId ?? job.id}
          resultId={resultId}
          listing={listing}
          openedReplacement={target ? job : undefined}
          sheetCandidate={target ? undefined : candidate}
        />
      </section>
    );
  }
  if (sourceOnly) {
    return <HdReview {...review} />;
  }
  if (review.review === "compare") {
    return <CompareReview {...review} />;
  }
  return <GridReview {...review} adjustGrid={adjustGrid} />;
}

function SavedClipList({
  records,
  open,
}: {
  records: JobsContext["generationRecords"];
  open: (resultId: string) => void;
}) {
  const clips = records?.flatMap(({ resultId, clip }) =>
    clip ? [{ resultId, title: clip.title }] : []
  );
  if (clips === undefined || clips.length === 0) {
    return null;
  }
  return (
    <section className="jobs-focus" aria-label="Saved clips">
      <h2>Saved clips</h2>
      {clips.map(({ resultId, title }) => (
        <Button
          key={resultId}
          type="button"
          variant="secondary"
          onClick={() => {
            open(resultId);
          }}
        >
          Review saved clip {title}
        </Button>
      ))}
    </section>
  );
}

function SavedClipReview({
  ctx,
  resultId,
  listing,
  back,
}: {
  ctx: JobsContext;
  resultId: string;
  listing: GenerationJob[] | undefined;
  back: () => void;
}) {
  const clip = ctx.generationRecords?.find(
    (record) => record.resultId === resultId
  )?.clip;
  return (
    <section
      className="jobs-focus clip-review-focus"
      aria-label="Clip candidate review"
    >
      <header className="jobs-focus-header">
        <div>
          <Button
            type="button"
            variant="ghost"
            className="jobs-breadcrumb"
            onClick={back}
          >
            ‹ Jobs
          </Button>
          {clip && <h2>{clip.title}</h2>}
        </div>
      </header>
      {clip ? (
        <ClipReview
          ctx={ctx}
          jobId={clip.jobId}
          resultId={resultId}
          listing={listing ?? []}
        />
      ) : (
        <p role="alert">This saved clip is unavailable.</p>
      )}
    </section>
  );
}

export function JobsWorkspace({
  active,
  ctx: baseCtx,
  listing,
  usage,
  projectName,
  reviewRequest,
  openComposer,
  listingState,
}: {
  active: boolean;
  ctx: JobsContext;
  listing: GenerationJob[] | undefined;
  usage: UsageLimit | undefined;
  projectName: string;
  reviewRequest?: JobOpenRequest;
  openComposer?: () => void;
  listingState: ListingState;
}) {
  const store = useCreateStore<WorkspaceState>(initialState);
  const state = useSelector(store);
  // Moving anywhere else drops a pending request to open an approval panel.
  const setWorkspace = (
    change: (current: WorkspaceState) => Partial<WorkspaceState>
  ) => {
    store.setState((current) => ({
      ...current,
      approvalSlotId: undefined,
      ...change(current),
    }));
  };
  const navigate = (change: Parameters<typeof setWorkspace>[0]) => {
    setWorkspace((current) => ({
      ...change(current),
      consumedRequest: reviewRequest ?? current.consumedRequest,
    }));
  };
  const ctx: JobsContext = {
    ...baseCtx,
    openEditor: (editor) => {
      const { candidate, selection } = editor;
      // Approval can publish a different result while this editor is open.
      const input =
        baseCtx.revisions.get(candidate.resultId) ??
        selection?.preview.inputCandidate ??
        candidate;
      navigate(() => ({ editor: { ...editor, input } }));
    },
  };
  useEffect(() => {
    if (!active) {
      store.setState((current) =>
        current.approvalSlotId === undefined
          ? current
          : { ...current, approvalSlotId: undefined }
      );
    }
  }, [active, store]);
  const viewStore = useCreateStore<StageView>({
    image: "prepared",
    zoom: "fit",
  });
  const openRequestedJob = useEffectEvent(
    (request: JobOpenRequest, job: GenerationJob | undefined) => {
      const counts =
        request.mode === "review" && job !== undefined
          ? jobCounts(job, ctx.approved, ctx.setAside)
          : undefined;
      const slot =
        counts?.unapproved.find(canApprove) ??
        counts?.unapproved[0] ??
        counts?.candidates[0];
      setWorkspace((current) => ({
        consumedRequest:
          job !== undefined || request.mode === "detail"
            ? request
            : current.consumedRequest,
        jobId: request.jobId,
        savedClipResultId: undefined,
        attemptId: undefined,
        slotId: slot?.id ?? null,
        mode: requestedMode(request, job, slot),
        review: "compare",
        page:
          slot === undefined || job === undefined
            ? 0
            : comparePage(ctx, job, slot.id),
        editor: undefined,
      }));
    }
  );
  useEffect(() => {
    if (
      reviewRequest === undefined ||
      reviewRequest === store.state.consumedRequest
    ) {
      return;
    }
    const requestedJob = listing?.find((job) => job.id === reviewRequest.jobId);
    openRequestedJob(reviewRequest, requestedJob);
  }, [listing, reviewRequest, store]);
  const entries: RailEntry[] = (listing ?? []).map((job) => ({
    job,
    counts: jobCounts(job, ctx.approved, ctx.setAside),
  }));
  const entry = entries.find(({ job }) => job.id === state.jobId);
  const waiting = waitingSummary(entries, usage);
  const openJob = (jobId: string, slotId: string | null = null) => {
    navigate(() => ({
      jobId,
      savedClipResultId: undefined,
      attemptId: undefined,
      slotId,
      mode: "detail",
      page: 0,
      editor: undefined,
    }));
  };
  const back = () => {
    navigate(() => ({
      jobId: null,
      savedClipResultId: undefined,
      slotId: null,
      attemptId: undefined,
      editor: undefined,
    }));
  };
  const rail = (
    <JobsRail
      ctx={ctx}
      entries={entries}
      selectedJobId={state.jobId}
      filter={state.filter}
      onFilter={(filter) => {
        store.setState((current) => ({ ...current, filter }));
      }}
      onSelect={(jobId) => {
        openJob(jobId);
      }}
      onOverview={back}
    />
  );
  if (state.savedClipResultId !== undefined) {
    return (
      <div className="jobs-workspace" data-layout="detail">
        {rail}
        <SavedClipReview
          ctx={ctx}
          resultId={state.savedClipResultId}
          listing={listing}
          back={back}
        />
      </div>
    );
  }
  if (entry === undefined) {
    return (
      <div className="jobs-workspace" data-layout="overview">
        {rail}
        <div className="jobs-overview-column">
          {usage !== undefined &&
            (usage.state !== "available" || waiting.count > 0) && (
              <div className="jobs-overview-banner">
                <UsageBanner ctx={ctx} status={usage} waiting={waiting} />
              </div>
            )}
          <ListingStatus state={listingState} />
          <SavedClipList
            records={ctx.generationRecords}
            open={(resultId) => {
              navigate(() => ({ savedClipResultId: resultId, jobId: null }));
            }}
          />
          {(listingState === "ready" || listingState === "failed") && (
            <JobsOverview
              ctx={ctx}
              entries={entries}
              projectName={projectName}
              usage={usage}
              openComposer={openComposer}
              openJob={(jobId) => {
                openJob(jobId);
              }}
              openSlot={(jobId, slot, review) => {
                const opened = entries.find(({ job }) => job.id === jobId);
                navigate(() => ({
                  jobId,
                  slotId: slot.id,
                  mode: review ? "review" : "detail",
                  review: "compare",
                  page:
                    opened === undefined
                      ? 0
                      : comparePage(ctx, opened.job, slot.id),
                }));
              }}
            />
          )}
        </div>
      </div>
    );
  }
  const original = entry.job;
  const editor = state.editor?.jobId === original.id ? state.editor : undefined;
  const job = reviewJob(original, state);
  const counts =
    job === original
      ? entry.counts
      : jobCounts(job, ctx.approved, ctx.setAside);
  const slot =
    job.slots.find((candidate) => candidate.id === state.slotId) ??
    defaultSlot(job);
  if (slot === undefined) {
    return null;
  }
  // The visible Compare page follows the selected slot; the page toggle
  // still moves it freely until the next selection.
  const selectSlot = (slotId: string, approvalSlotId?: string) => {
    navigate((current) => ({
      slotId,
      approvalSlotId,
      attemptId: undefined,
      review: current.review === "grid" ? "single" : current.review,
      page: comparePage(ctx, job, slotId),
    }));
  };
  const openReview: DetailProps["openReview"] = (review, slotId) => {
    navigate((current) => {
      const target = reviewableSlot(
        job,
        counts,
        slot,
        slotId ?? current.slotId
      );
      return {
        mode: "review",
        review,
        slotId: target.id,
        page: comparePage(ctx, job, target.id),
      };
    });
  };
  const detail = {
    ctx,
    job,
    counts,
    slot,
    usage,
    waiting,
    selectSlot: (slotId: string) => {
      selectSlot(slotId);
    },
    reviewAttempt: (attemptId: string) => {
      navigate(() => ({
        slotId: slot.id,
        attemptId,
        mode: "review",
        review: "single",
      }));
    },
    openReview,
    back,
  };
  const target = pixelTarget(job);
  let surface = <JobDetail {...detail} viewStore={viewStore} />;
  if (state.mode === "review" && slotCandidate(slot) !== undefined) {
    const review = {
      ...detail,
      review:
        state.review === "compare" && targetSizeSchema.safeParse(target).success
          ? ("compare" as const)
          : ("single" as const),
      page: state.page,
      setPage: (page: number) => {
        store.setState((current) => ({ ...current, page }));
      },
      approval: reviewApproval(
        store,
        slot,
        nextUnapprovedSlot(job, slot, ctx.approved.union(ctx.setAside)),
        selectSlot
      ),
      showDetail: (slotId: string) => {
        navigate(() => ({
          slotId,
          attemptId: undefined,
          mode: "detail",
        }));
      },
    };
    surface = (
      <CandidateReviewSurface
        review={review}
        sourceOnly={target === undefined}
        adjustGrid={state.review === "grid"}
        listing={listing ?? []}
      />
    );
  }
  return (
    <>
      <div
        className="jobs-workspace"
        data-layout="detail"
        hidden={editor !== undefined}
      >
        {rail}
        {surface}
      </div>
      {editor !== undefined && (
        <JobsEditor
          ctx={ctx}
          job={original}
          request={editor}
          onBack={() => {
            navigate(() => ({ editor: undefined }));
          }}
        />
      )}
    </>
  );
}
