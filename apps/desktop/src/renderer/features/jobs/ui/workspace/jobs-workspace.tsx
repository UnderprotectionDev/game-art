import type { GenerationJob, UsageLimit } from "@gameartcraft/contracts";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useEffect } from "react";

import { jobCounts, slotCandidate } from "../job-view-model";
import type { Slot } from "../job-view-model";
import { CompareReview, GridReview, HdReview } from "./candidate-review";
import { canApprove } from "./inspector";
import { UsageBanner } from "./job-banner";
import { JobDetail } from "./job-detail";
import type { StageView } from "./job-stage";
import { JobsOverview } from "./jobs-overview";
import { JobsRail } from "./jobs-rail";
import type { JobFilter, RailEntry } from "./jobs-rail";
import type { JobsContext } from "./types";

interface WorkspaceState {
  jobId: string | null;
  slotId: string | null;
  mode: "detail" | "review";
  review: "single" | "compare";
  filter: JobFilter;
  page: number;
  attemptId?: string;
}

const initialState: WorkspaceState = {
  jobId: null,
  slotId: null,
  mode: "detail",
  review: "single",
  filter: "all",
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

export function JobsWorkspace({
  ctx,
  listing,
  usage,
  projectName,
  reviewRequest,
  openComposer,
  listingError,
}: {
  ctx: JobsContext;
  listing: GenerationJob[] | undefined;
  usage: UsageLimit | undefined;
  projectName: string;
  reviewRequest?: { jobId: string };
  openComposer?: () => void;
  listingError: boolean;
}) {
  const store = useCreateStore<WorkspaceState>(initialState);
  const state = useSelector(store);
  const viewStore = useCreateStore<StageView>({
    image: "prepared",
    zoom: null,
  });
  // Each Review candidates request targets its job once, even a repeated one.
  useEffect(() => {
    if (reviewRequest !== undefined) {
      store.setState((current) => ({
        ...current,
        jobId: reviewRequest.jobId,
        attemptId: undefined,
        slotId: null,
        mode: "detail",
      }));
    }
  }, [reviewRequest, store]);
  const entries: RailEntry[] = (listing ?? []).map((job) => ({
    job,
    counts: jobCounts(job, ctx.approved),
  }));
  const entry = entries.find(({ job }) => job.id === state.jobId);
  const waitingJob = entries.find(({ counts }) => counts.waiting.length > 0);
  const waiting = {
    count: entries.reduce(
      (total, { counts }) => total + counts.waiting.length,
      0
    ),
    job: waitingJob?.job,
  };
  const openJob = (jobId: string, slotId: string | null = null) => {
    store.setState((current) => ({
      ...current,
      jobId,
      attemptId: undefined,
      slotId,
      mode: "detail",
      page: 0,
    }));
  };
  const back = () => {
    store.setState((current) => ({
      ...current,
      jobId: null,
      slotId: null,
      attemptId: undefined,
    }));
  };
  const rail = (
    <JobsRail
      ctx={ctx}
      entries={entries}
      selectedJobId={entry ? entry.job.id : null}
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
  if (entry === undefined) {
    return (
      <div className="jobs-workspace" data-layout="overview">
        {rail}
        <div className="jobs-overview-column">
          {usage !== undefined && usage.state !== "available" && (
            <div className="jobs-overview-banner">
              <UsageBanner ctx={ctx} status={usage} waiting={waiting} />
            </div>
          )}
          {listingError && (
            <p role="alert" className="jobs-alert">
              Generation job journal unavailable.
            </p>
          )}
          {listing === undefined && !listingError ? (
            <output className="jobs-loading">Loading jobs…</output>
          ) : (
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
                store.setState((current) => ({
                  ...current,
                  jobId,
                  slotId: slot.id,
                  mode: review ? "review" : "detail",
                  review: "single",
                  page: 0,
                }));
              }}
            />
          )}
        </div>
      </div>
    );
  }
  const original = entry.job;
  const job = reviewJob(original, state);
  const counts = job === original ? entry.counts : jobCounts(job, ctx.approved);
  const slot =
    job.slots.find((candidate) => candidate.id === state.slotId) ??
    defaultSlot(job);
  if (slot === undefined) {
    return null;
  }
  const selectSlot = (slotId: string) => {
    store.setState((current) => ({ ...current, slotId, attemptId: undefined }));
  };
  const openReview = (review: "single" | "compare", slotId?: string) => {
    store.setState((current) => {
      const chosen =
        job.slots.find(
          (candidate) => candidate.id === (slotId ?? current.slotId)
        ) ?? slot;
      const reviewable = canApprove(chosen)
        ? chosen
        : (counts.unapproved.find((candidate) => canApprove(candidate)) ??
          counts.candidates.find((candidate) => canApprove(candidate)) ??
          chosen);
      return {
        ...current,
        mode: "review",
        review,
        slotId: reviewable.id,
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
    selectSlot,
    reviewAttempt: (attemptId: string) => {
      store.setState((current) => ({
        ...current,
        slotId: slot.id,
        attemptId,
        mode: "review",
        review: "single",
      }));
    },
    openReview,
    back,
  };
  const hd = job.request.settings?.artType === "hd";
  const reviewing =
    state.mode === "review" && slotCandidate(slot) !== undefined;
  let surface = <JobDetail {...detail} viewStore={viewStore} />;
  if (reviewing) {
    const review = {
      ...detail,
      review: hd ? ("single" as const) : state.review,
      page: state.page,
      setPage: (page: number) => {
        store.setState((current) => ({ ...current, page }));
      },
      showDetail: (slotId: string) => {
        store.setState((current) => ({
          ...current,
          slotId,
          attemptId: undefined,
          mode: "detail",
        }));
      },
    };
    if (hd) {
      surface = <HdReview {...review} />;
    } else if (review.review === "compare") {
      surface = <CompareReview {...review} />;
    } else {
      surface = <GridReview {...review} />;
    }
  }
  return (
    <div className="jobs-workspace" data-layout="detail">
      {rail}
      {surface}
    </div>
  );
}
