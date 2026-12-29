import { motionReplacement, targetSizeSchema } from "@gameartcraft/contracts";
import type {
  Candidate,
  GenerationJob,
  UsageLimit,
} from "@gameartcraft/contracts";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/react-store";
import { useEffect, useEffectEvent } from "react";
import type { ReactNode } from "react";

import { ClipHeader } from "../../../animations/ui/clip-header";
import { ClipReview } from "../../../animations/ui/clip-review";
import { clipDisplayName } from "../../../animations/ui/motion-presets";
import { PendingClipReview } from "../../../animations/ui/pending-clip-review";
import { ReviewAnimationRail } from "../../../animations/ui/review-animation-rail";
import { SavedClips } from "../../../animations/ui/saved-clips";
import { ViewReview } from "../../../characters/ui/views/view-review";
import { isViewJob } from "../../../characters/ui/views/view-review-model";
import { referenceDisplayName } from "../../../styles/ui/profile-reference";
import { isTilesetJob } from "../../../tilesets/ui/tileset-entries";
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
import type { JobImages } from "./candidate-questions";
import { CompareReview, GridReview, HdReview } from "./candidate-review";
import type { ReviewProps } from "./candidate-review";
import { UsageBanner } from "./job-banner";
import { JobBanners, JobDetail, PersistenceAlert } from "./job-detail";
import type { DetailProps } from "./job-detail";
import type { StageView } from "./job-stage";
import { JobsOverview } from "./jobs-overview";
import { JobsRail } from "./jobs-rail";
import type { JobFilter, RailEntry } from "./jobs-rail";
import { comparePage } from "./review-reference";
import { SentImagesReview } from "./sent-images-review";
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
  /** Which images of the open job are on screen. */
  images: JobImages["view"];
}

const initialState: WorkspaceState = {
  jobId: null,
  slotId: null,
  mode: "detail",
  review: "single",
  filter: "active",
  page: 0,
  images: "candidates",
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
          title: `Edit ${jobTitle(job)}`,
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

function isDrawingClip(job: GenerationJob | undefined, slot?: Slot) {
  if (
    job === undefined ||
    !job.canCancel ||
    job.request.motion === undefined ||
    motionReplacement(job.request.motion) !== undefined
  ) {
    return false;
  }
  const status = (slot ?? defaultSlot(job))?.status;
  return (
    status === "waiting" ||
    status === "running" ||
    status === "candidateAwaitingTurn"
  );
}

/** A redraw without a result yet is followed on the frame it belongs to. */
function isOpenRedraw(job: GenerationJob | undefined, slot?: Slot) {
  if (job === undefined || !motionReplacement(job.request.motion)) {
    return false;
  }
  const current = slot ?? defaultSlot(job);
  return current !== undefined && slotCandidate(current) === undefined;
}

function animationReviewRevision(
  state: WorkspaceState,
  job: GenerationJob,
  slot: Slot
): string | undefined {
  return state.mode === "review" &&
    job.request.motion !== undefined &&
    (slotCandidate(slot) !== undefined ||
      isDrawingClip(job, slot) ||
      isOpenRedraw(job, slot))
    ? job.request.referenceRevisionId
    : undefined;
}

/** A redraw is named after the clip it repairs. */
function clipTitle(
  job: GenerationJob,
  listing: readonly GenerationJob[],
  records: JobsContext["generationRecords"]
) {
  const parentId = motionReplacement(job.request.motion)?.clipJobId;
  if (parentId === undefined) {
    return jobTitle(job);
  }
  const parent = listing.find(({ id }) => id === parentId);
  return parent
    ? jobTitle(parent)
    : clipDisplayName(
        records?.find(({ clip }) => clip?.jobId === parentId)?.clip?.title ??
          "Clip"
      );
}

function CandidateReviewSurface({
  review,
  sourceOnly,
  adjustGrid,
  listing,
  openDetail,
}: {
  review: ReviewProps;
  sourceOnly: boolean;
  adjustGrid: boolean;
  listing: GenerationJob[];
  openDetail: (jobId: string) => void;
}) {
  const { back, ctx, job, slot } = review;
  const candidate = slotCandidate(slot);
  const { motion } = job.request;
  const target = motionReplacement(motion);
  const resultId = target?.clipResultId ?? candidate?.resultId;
  if (motion !== undefined && resultId !== undefined) {
    return (
      <section
        className="jobs-focus clip-review-focus clip-workspace"
        aria-label="Clip candidate review"
      >
        <ClipReview
          heading={{
            title: clipTitle(job, listing, ctx.generationRecords),
            kind: "new clip",
            jobLabel: shortJobId(job),
            back,
          }}
          notices={<PersistenceAlert job={job} />}
          openDetail={openDetail}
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

function PendingClipSurface(detail: DetailProps) {
  const { ctx, job, slot, back } = detail;
  return (
    <section
      className="jobs-focus clip-review-focus clip-workspace clip-pending"
      aria-label="Drawing the clip"
    >
      <PendingClipReview
        ctx={ctx}
        job={job}
        slot={slot}
        title={jobTitle(job)}
        back={back}
        notices={
          <>
            <JobBanners {...detail} />
            <PersistenceAlert job={job} />
          </>
        }
      />
    </section>
  );
}

function JobSurface({
  detail,
  store,
  viewStore,
  listing,
  selectSlot,
  navigate,
}: {
  detail: DetailProps;
  store: Store<WorkspaceState>;
  viewStore: Store<StageView>;
  listing: GenerationJob[] | undefined;
  selectSlot: (slotId: string, approvalSlotId?: string) => void;
  navigate: (
    change: (current: WorkspaceState) => Partial<WorkspaceState>
  ) => void;
}) {
  const { ctx, job, slot } = detail;
  const { state } = store;
  const candidate = slotCandidate(slot);
  // The generic review can't approve a direction view.
  if (isViewJob(job) && candidate !== undefined) {
    return (
      <ViewReview
        ctx={ctx}
        job={job}
        slot={slot}
        candidate={candidate}
        listing={listing ?? []}
        back={detail.back}
        openJob={(jobId) => {
          navigate(() => ({
            jobId,
            slotId: null,
            attemptId: undefined,
            mode: "review",
          }));
        }}
      />
    );
  }
  const target = pixelTarget(job);
  const review: ReviewProps = {
    ...detail,
    review:
      state.review === "compare" && targetSizeSchema.safeParse(target).success
        ? "compare"
        : "single",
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
  const { referenceReview } = ctx;
  const { references } = job.request;
  if (state.images === "sent" && referenceReview && references) {
    return (
      <SentImagesReview
        {...review}
        review={referenceReview}
        references={references}
      />
    );
  }
  if (state.mode !== "review") {
    return <JobDetail {...detail} viewStore={viewStore} />;
  }
  if (isDrawingClip(job, slot)) {
    return <PendingClipSurface {...detail} />;
  }
  if (slotCandidate(slot) === undefined && !isOpenRedraw(job, slot)) {
    return <JobDetail {...detail} viewStore={viewStore} />;
  }
  return (
    <CandidateReviewSurface
      review={review}
      sourceOnly={target === undefined}
      adjustGrid={state.review === "grid"}
      listing={listing ?? []}
      openDetail={(jobId) => {
        navigate(() => ({
          jobId,
          savedClipResultId: undefined,
          slotId: null,
          attemptId: undefined,
          mode: "detail",
        }));
      }}
    />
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
      className="jobs-focus clip-review-focus clip-workspace"
      aria-label="Clip candidate review"
    >
      {clip ? (
        <ClipReview
          ctx={ctx}
          jobId={clip.jobId}
          resultId={resultId}
          listing={listing ?? []}
          heading={{
            title: clipDisplayName(clip.title),
            kind: "saved clip",
            back,
          }}
        />
      ) : (
        <div className="clip-main">
          <ClipHeader heading={{ title: "Clip", kind: "saved clip", back }} />
          <p role="alert">This saved clip is unavailable.</p>
        </div>
      )}
    </section>
  );
}

function JobWorkArea({
  children,
  rail,
  ctx,
  listing,
  revisionId,
  selectedJobId,
  selectedResultId,
  openJob,
  openSaved,
  openMotionComposer,
  openReference,
  hidden,
}: {
  children: ReactNode;
  rail: ReactNode;
  ctx: JobsContext;
  listing?: GenerationJob[];
  revisionId?: string;
  selectedJobId?: string;
  selectedResultId?: string;
  openJob: (id: string) => void;
  openSaved: (id: string) => void;
  openMotionComposer?: (id: string) => void;
  openReference?: (id: string) => void;
  hidden?: boolean;
}) {
  return (
    <div
      className="jobs-workspace"
      data-layout={revisionId === undefined ? "detail" : "animation"}
      hidden={hidden}
    >
      {revisionId === undefined ? (
        rail
      ) : (
        <ReviewAnimationRail
          ctx={ctx}
          revisionId={revisionId}
          listing={listing}
          selectedJobId={selectedJobId}
          selectedResultId={selectedResultId}
          openJob={openJob}
          openSaved={openSaved}
          openMotionComposer={openMotionComposer}
          openReference={openReference}
        />
      )}
      {children}
    </div>
  );
}

function savedClipRevision(ctx: JobsContext, id: string) {
  return ctx.generationRecords?.find(({ resultId }) => resultId === id)?.clip
    ?.referenceRevisionId;
}

function clipJobId(job: GenerationJob) {
  return motionReplacement(job.request.motion)?.clipJobId ?? job.id;
}

export function JobsWorkspace({
  active,
  ctx: baseCtx,
  listing,
  usage,
  projectName,
  reviewRequest,
  openTileset,
  openComposer,
  openMotionComposer,
  openReference,
  listingState,
}: {
  active: boolean;
  ctx: JobsContext;
  listing: GenerationJob[] | undefined;
  usage: UsageLimit | undefined;
  projectName: string;
  reviewRequest?: JobOpenRequest;
  /** Tilesets are reviewed in their own tab, never here. */
  openTileset: (jobId: string, slotId?: string) => void;
  openComposer?: () => void;
  openMotionComposer?: (id: string) => void;
  openReference?: (id: string) => void;
  listingState: ListingState;
}) {
  const store = useCreateStore<WorkspaceState>(initialState);
  const state = useSelector(store);
  // Moving anywhere else drops a pending request to open an approval panel.
  const setWorkspace = (
    change: (current: WorkspaceState) => Partial<WorkspaceState>
  ) => {
    store.setState((current) => {
      const changes = change(current);
      const jobId = changes.jobId === undefined ? current.jobId : changes.jobId;
      return {
        ...current,
        approvalSlotId: undefined,
        images: jobId === current.jobId ? current.images : "candidates",
        ...changes,
      };
    });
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
      if (job !== undefined && isTilesetJob(job)) {
        setWorkspace(() => ({ consumedRequest: request, jobId: null }));
        openTileset(job.id, request.slotId);
        return;
      }
      // The Project keeps a clip after its Job left the journal.
      const saved =
        request.mode === "review" && job === undefined && listing !== undefined
          ? ctx.generationRecords?.find(
              ({ clip }) => clip?.jobId === request.jobId
            )
          : undefined;
      if (saved) {
        setWorkspace(() => ({
          consumedRequest: request,
          jobId: null,
          savedClipResultId: saved.resultId,
          slotId: null,
          attemptId: undefined,
          editor: undefined,
        }));
        return;
      }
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
        images: "candidates",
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
    const job = entries.find((item) => item.job.id === jobId)?.job;
    if (job !== undefined && isTilesetJob(job)) {
      openTileset(job.id);
      return;
    }
    navigate(() => ({
      jobId,
      savedClipResultId: undefined,
      attemptId: undefined,
      slotId,
      mode: isDrawingClip(job) || isOpenRedraw(job) ? "review" : "detail",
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
  const openClipJob = (jobId: string) => {
    navigate(() => ({
      jobId,
      savedClipResultId: undefined,
      slotId: null,
      attemptId: undefined,
      mode: "review",
      editor: undefined,
    }));
  };
  const openSaved = (resultId: string) => {
    navigate(() => ({
      savedClipResultId: resultId,
      jobId: null,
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
  const savedResult = state.savedClipResultId;
  if (savedResult !== undefined) {
    return (
      <JobWorkArea
        rail={rail}
        ctx={ctx}
        listing={listing}
        revisionId={savedClipRevision(ctx, savedResult)}
        selectedResultId={savedResult}
        openJob={openClipJob}
        openSaved={openSaved}
        openMotionComposer={openMotionComposer}
        openReference={openReference}
      >
        <SavedClipReview
          ctx={ctx}
          resultId={savedResult}
          listing={listing}
          back={back}
        />
      </JobWorkArea>
    );
  }
  if (entry === undefined || isTilesetJob(entry.job)) {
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
          <SavedClips
            clips={ctx.clips}
            projectId={ctx.projectId}
            records={ctx.generationRecords}
            review={openSaved}
            openClip={ctx.openClip}
            openSheet={ctx.openClipSheet}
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
                if (opened !== undefined && isTilesetJob(opened.job)) {
                  openTileset(jobId, slot.id);
                  return;
                }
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
    images: {
      view: state.images,
      open: (images: JobImages["view"]) => {
        navigate(() => ({ images, slotId: slot.id }));
      },
    },
  };
  const clipRevision = animationReviewRevision(state, job, slot);
  return (
    <>
      <JobWorkArea
        rail={rail}
        ctx={ctx}
        listing={listing}
        revisionId={clipRevision}
        selectedJobId={clipJobId(job)}
        openJob={openClipJob}
        openSaved={openSaved}
        openMotionComposer={openMotionComposer}
        openReference={openReference}
        hidden={editor !== undefined}
      >
        <JobSurface
          detail={detail}
          store={store}
          viewStore={viewStore}
          listing={listing}
          selectSlot={selectSlot}
          navigate={navigate}
        />
      </JobWorkArea>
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
