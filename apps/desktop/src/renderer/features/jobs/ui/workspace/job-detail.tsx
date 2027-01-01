import { jobErrors } from "@gameartcraft/contracts";
import type { GenerationJob, UsageLimit } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { Store } from "@tanstack/react-store";
import type { ReactNode } from "react";

import { CancelJob } from "../cancel-job";
import {
  artTypeLabel,
  canApprove,
  latestAttempt,
  referenceCapacityChanged,
  shortCandidateId,
  shortJobId,
  slotCandidate,
  slotExplanation,
  slotName,
  slotNames,
  targetLabel,
  trayStatus,
  jobTitle,
} from "../job-view-model";
import type { JobCounts, Slot } from "../job-view-model";
import { JobImagesTabs } from "./candidate-questions";
import type { JobImages } from "./candidate-questions";
import {
  InspectorShell,
  OpenInEditor,
  RetryAction,
  ReuseRequest,
  SlotFacts,
  SlotHistory,
} from "./inspector";
import { CancellingBanner, UnknownBanner, UsageBanner } from "./job-banner";
import { JobStage, SlotTray } from "./job-stage";
import type { StageView } from "./job-stage";
import { CandidateThumb, SlotThumb } from "./slot-thumb";
import type { JobsContext } from "./types";

export interface DetailProps {
  ctx: JobsContext;
  job: GenerationJob;
  counts: JobCounts;
  slot: Slot;
  usage: UsageLimit | undefined;
  waiting: { count: number; job?: GenerationJob };
  reviewAttempt: (attemptId: string) => void;
  selectSlot: (slotId: string) => void;
  openReview: (review: "single" | "compare" | "grid", slotId?: string) => void;
  back: () => void;
  images?: JobImages;
}

export function JobBanners({
  ctx,
  job,
  counts,
  usage,
  waiting,
}: Pick<DetailProps, "ctx" | "job" | "counts" | "usage" | "waiting">) {
  if (referenceCapacityChanged(job)) {
    return (
      <p role="alert" className="jobs-alert">
        Codex can take fewer images this time. No images were sent. Choose which
        images to send in Generate.
      </p>
    );
  }
  if (usage !== undefined && usage.state !== "available") {
    return (
      <UsageBanner
        ctx={ctx}
        status={usage}
        waiting={waiting}
        aside={waiting.job?.id !== job.id}
      />
    );
  }
  if (job.cancelRequested && job.canCancel) {
    return <CancellingBanner job={job} counts={counts} />;
  }
  if (usage !== undefined && waiting.count > 0) {
    return (
      <UsageBanner
        ctx={ctx}
        status={usage}
        waiting={waiting}
        aside={waiting.job?.id !== job.id}
      />
    );
  }
  if (counts.unknown.length > 0 && !job.canCancel) {
    return <UnknownBanner counts={counts} />;
  }
  return null;
}

export function FocusHeader({
  job,
  meta,
  title,
  back,
  children,
}: {
  job: {
    id: string;
    /** Missing once the job left the journal. */
    request?: Pick<GenerationJob["request"], "prompt">;
  };
  meta: ReactNode;
  title: ReactNode;
  back: () => void;
  children?: ReactNode;
}) {
  return (
    <header className="jobs-focus-header">
      <div>
        <p className="jobs-focus-meta">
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
          <span>
            {shortJobId(job)} · {meta}
          </span>
        </p>
        <h2 title={job.request?.prompt}>{title}</h2>
      </div>
      {children}
    </header>
  );
}

function headerCounts(counts: JobCounts, job: GenerationJob, paused: boolean) {
  const parts: string[] = [];
  if (counts.failed.length > 0) {
    parts.push(`${counts.failed.length} failed`);
  }
  if (counts.unknown.length > 0) {
    parts.push(`${counts.unknown.length} unknown`);
  }
  if (job.cancelRequested && counts.running.length > 0) {
    parts.push(`${counts.running.length} stopping`);
  } else if (counts.running.length > 0) {
    parts.push(`${counts.running.length} running`);
  }
  if (counts.waiting.length > 0 && !job.cancelRequested) {
    parts.push(
      `${counts.waiting.length} ${paused || job.paused ? "waiting" : "queued"}`
    );
  }
  return parts;
}

function jobMeta(job: GenerationJob) {
  return [
    artTypeLabel(job),
    targetLabel(job),
    job.artDirection?.profile?.name,
    job.artDirection?.palette &&
      `${job.artDirection.palette.name}${job.artDirection.paletteLock ? " · Palette Lock" : ""}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function PersistenceAlert({ job }: { job: GenerationJob }) {
  if (!job.persistenceFailure) {
    return null;
  }
  const { error, slotId, attemptId, retrying } = job.persistenceFailure;
  // The message leads; the correlation IDs follow as a quiet diagnostic line
  // and unknown parts are left out instead of printed as "unknown".
  const where = [
    `Job ${job.id}`,
    slotId !== null && `Slot ${slotId}`,
    attemptId !== null && `Attempt ${attemptId}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <p role="alert" className="jobs-alert">
      {retrying
        ? "The job journal can't be saved right now. Checked PNGs are safe in the project. GameArtCraft keeps trying and sends no new AI request until then."
        : `${jobErrors[error].message} Cancel the job to reconcile before retrying.`}{" "}
      <span className="jobs-alert-where">{where}</span>
    </p>
  );
}

type InspectorContext = "limit" | "continue" | "cancel" | "unknown" | null;

function inspectorContext(
  job: GenerationJob,
  counts: JobCounts,
  usage: UsageLimit | undefined
): InspectorContext {
  if (job.cancelRequested && job.canCancel) {
    return "cancel";
  }
  if (counts.waiting.length > 0 && usage?.state === "blocked") {
    return "limit";
  }
  if (
    counts.waiting.length > 0 &&
    (usage?.state === "awaitingContinuation" ||
      (usage?.state === "available" && job.paused))
  ) {
    return "continue";
  }
  if (counts.unknown.length > 0 && !job.canCancel) {
    return "unknown";
  }
  return null;
}

const contextTitles: Record<Exclude<InspectorContext, null>, string> = {
  limit: "During the limit",
  continue: "Continue",
  cancel: "Cancelling",
  unknown: "Outcome unknown",
};

function ContextRow({
  ctx,
  job,
  slot,
  title,
  text,
  tone,
  children,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
  title: string;
  text: string;
  tone?: string;
  children?: ReactNode;
}) {
  return (
    <li className="jobs-context-row">
      <SlotThumb ctx={ctx} job={job} slot={slot} />
      <span>
        <strong>{title}</strong>
        <span data-tone={tone}>{text}</span>
      </span>
      {children}
    </li>
  );
}

function ContextSection({
  ctx,
  job,
  counts,
  context,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  counts: JobCounts;
  context: Exclude<InspectorContext, null>;
}) {
  if (context === "unknown") {
    const sent = job.slots.reduce(
      (total, slot) => total + slot.attempts.length,
      0
    );
    return (
      <>
        <section className="jobs-inspector-section" aria-label="What happened">
          <h4>What happened</h4>
          <ul className="jobs-happened">
            <li>
              {sent} {sent === 1 ? "request" : "requests"} sent
            </li>
            {counts.candidates.length > 0 && (
              <li>{slotNames(counts.candidates)} PNGs checked</li>
            )}
            <li>No terminal result for {slotNames(counts.unknown)}</li>
          </ul>
        </section>
        <section className="jobs-inspector-section" aria-label="Each slot">
          <h4>Each slot</h4>
          <ol className="jobs-context-list">
            {job.slots.map((slot) => {
              const candidate = slotCandidate(slot);
              if (candidate) {
                const approved = ctx.approved.has(candidate.resultId);
                return (
                  <ContextRow
                    key={slot.id}
                    ctx={ctx}
                    job={job}
                    slot={slot}
                    title={`${slotName(slot)} · ${shortCandidateId(candidate)}`}
                    text={
                      approved ? "Approved" : trayStatus(slot, ctx.paused).label
                    }
                    tone={approved ? "success" : "review"}
                  />
                );
              }
              return (
                <ContextRow
                  key={slot.id}
                  ctx={ctx}
                  job={job}
                  slot={slot}
                  title={`${slotName(slot)} · ${slot.status === "unknown" ? "outcome unknown" : trayStatus(slot, ctx.paused || job.paused).label.toLowerCase()}`}
                  text={
                    slot.status === "unknown"
                      ? "Couldn't tell if the AI finished"
                      : "No verified PNG"
                  }
                  tone={slot.status === "unknown" ? "info" : "danger"}
                >
                  <RetryAction
                    ctx={ctx}
                    job={job}
                    slot={slot}
                    primary={false}
                  />
                </ContextRow>
              );
            })}
          </ol>
          <p className="jobs-inspector-text">
            If the earlier request finished, a retry may count twice.
          </p>
        </section>
      </>
    );
  }
  const rows =
    context === "cancel"
      ? job.slots.filter(
          (slot) =>
            slot.status === "running" ||
            slot.status === "candidateAwaitingTurn" ||
            slot.status === "waiting" ||
            slot.status === "cancelled"
        )
      : counts.waiting;
  return (
    <section
      className="jobs-inspector-section"
      aria-label={
        context === "cancel" ? "Cancellation status" : "Waiting to send"
      }
    >
      <h4>
        {context === "cancel" ? "Cancellation status" : "Waiting to send"}
        <span className="jobs-chip" data-tone="warning">
          {rows.length} {rows.length === 1 ? "slot" : "slots"}
        </span>
      </h4>
      <ol className="jobs-context-list">
        {rows.map((slot) => {
          const stopping =
            slot.status === "running" ||
            slot.status === "candidateAwaitingTurn";
          let title = `${slotName(slot)} · waiting · not sent`;
          let text = "No AI request used so far";
          if (context === "cancel" && stopping) {
            title = `${slotName(slot)} · stopping`;
            text = slotCandidate(slot)
              ? "Candidate saved · stopping"
              : "Waiting for the active attempt";
          } else if (context === "cancel" && slot.status === "cancelled") {
            title = `${slotName(slot)} · cancelled`;
            text =
              slot.attempts.length === 0
                ? "Not sent · no request used"
                : "Attempt ended without a verified PNG";
          }
          return (
            <ContextRow
              key={slot.id}
              ctx={ctx}
              job={job}
              slot={slot}
              title={title}
              text={text}
            />
          );
        })}
      </ol>
    </section>
  );
}

function SlotSummary({
  ctx,
  job,
  counts,
  slot,
  heading,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  counts: JobCounts;
  slot: Slot;
  heading: boolean;
}) {
  const candidate = slotCandidate(slot);
  return (
    <section className="jobs-inspector-section" aria-label="Selected slot">
      {heading && (
        <h4>
          Selected · {slotName(slot)}
          {candidate && ` · ${shortCandidateId(candidate)}`}
          {counts.unapproved.length > 0 && (
            <span className="jobs-chip" data-tone="review">
              {counts.unapproved.length}{" "}
              {counts.unapproved.length === 1 ? "PNG" : "PNGs"} to review
            </span>
          )}
        </h4>
      )}
      <SlotFacts ctx={ctx} slot={slot} />
      {!heading && (
        <p className="jobs-inspector-text">
          {slotExplanation(slot, job, ctx.approved)}
        </p>
      )}
    </section>
  );
}

function SlotActions({
  ctx,
  job,
  counts,
  slot,
  primaryTaken,
  openReview,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  counts: JobCounts;
  slot: Slot;
  primaryTaken: boolean;
  openReview: DetailProps["openReview"];
}) {
  const candidate = slotCandidate(slot);
  const others = counts.unapproved.filter((other) => other.id !== slot.id);
  if (candidate && job.request.motion !== undefined) {
    return (
      <Button
        type="button"
        className="jobs-action"
        onClick={() => {
          openReview("single", slot.id);
        }}
      >
        Review clip candidate
      </Button>
    );
  }
  const reviewOthers = others.length > 0 && (
    <Button
      type="button"
      variant={
        primaryTaken || slot.retryEligible || slot.status === "unknown"
          ? "secondary"
          : "default"
      }
      className="jobs-action"
      onClick={() => {
        openReview("compare", others[0]?.id);
      }}
    >
      Review {slotNames(others)}
    </Button>
  );
  if (candidate && canApprove(slot)) {
    const approved = ctx.approved.has(candidate.resultId);
    return (
      <>
        <Button
          type="button"
          variant={primaryTaken || approved ? "secondary" : "default"}
          className="jobs-action"
          onClick={() => {
            openReview("compare", slot.id);
          }}
        >
          {approved ? "View" : "Review"} {shortCandidateId(candidate)}
        </Button>
        <OpenInEditor ctx={ctx} job={job} slot={slot} candidate={candidate} />
        <RetryAction ctx={ctx} job={job} slot={slot} primary={false} />
      </>
    );
  }
  if (candidate) {
    return (
      <>
        <OpenInEditor ctx={ctx} job={job} slot={slot} candidate={candidate} />
        <RetryAction ctx={ctx} job={job} slot={slot} primary={false} />
      </>
    );
  }
  // A slot without a PNG offers Retry under its stage message instead.
  return reviewOthers;
}

/** The slot inspector's footnote; retry notes sit with Retry on the stage. */
function actionNote(slot: Slot) {
  if (slotCandidate(slot) !== undefined) {
    return null;
  }
  if (slot.status === "running" && slot.attempts.length > 1) {
    return `No duplicate request while Attempt ${slot.attempts.length} is running.`;
  }
  return null;
}

function retryNote(job: GenerationJob, slot: Slot) {
  const attempt = latestAttempt(slot);
  if (slot.status === "unknown" && slot.retryEligible) {
    return "If the earlier request finished, a retry may count twice.";
  }
  if (slot.retryEligible && attempt !== undefined) {
    return job.cancelRequested
      ? "Retry is unavailable while the job is cancelling."
      : "Existing verified Candidates are not regenerated.";
  }
  return null;
}

function SlotInspector({
  ctx,
  job,
  counts,
  slot,
  usage,
  openReview,
  reviewAttempt,
}: DetailProps) {
  const context = inspectorContext(job, counts, usage);
  const candidate = slotCandidate(slot);
  const attempt = latestAttempt(slot);
  let title: ReactNode = slotName(slot);
  if (context) {
    title = contextTitles[context];
  } else if (candidate) {
    title = `${slotName(slot)} · ${shortCandidateId(candidate)}`;
  }
  let note: ReactNode = attempt ? `Attempt ${slot.attempts.length}` : undefined;
  if (context) {
    note = shortJobId(job);
  }
  return (
    <InspectorShell
      title={title}
      note={note}
      actions={
        <SlotActions
          ctx={ctx}
          job={job}
          counts={counts}
          slot={slot}
          primaryTaken={context === "continue"}
          openReview={(review, slotId) => {
            openReview(review, slotId);
          }}
        />
      }
      footnote={actionNote(slot) ?? undefined}
    >
      {context && (
        <ContextSection ctx={ctx} job={job} counts={counts} context={context} />
      )}
      {context !== "unknown" && (
        <SlotSummary
          ctx={ctx}
          job={job}
          counts={counts}
          slot={slot}
          heading={context !== null}
        />
      )}
      {slot.attempts.slice(0, -1).map((previous, index) => {
        const kept = previous.candidate;
        if (
          !kept ||
          (previous.preparation !== undefined &&
            previous.preparation !== "locked")
        ) {
          return null;
        }
        return (
          <Button
            key={previous.id}
            type="button"
            variant="secondary"
            className="jobs-action"
            onClick={() => {
              reviewAttempt(previous.id);
            }}
          >
            <span className="jobs-thumb">
              <CandidateThumb ctx={ctx} job={job} candidate={kept} />
            </span>
            Review attempt {index + 1} · {shortCandidateId(kept)}
          </Button>
        );
      })}
      {context === null && <SlotHistory slot={slot} />}
    </InspectorShell>
  );
}

export function JobDetail(
  props: DetailProps & { viewStore: Store<StageView> }
) {
  const { ctx, job, counts, slot, selectSlot, back, viewStore } = props;
  const parts = headerCounts(counts, job, ctx.paused);
  const note = retryNote(job, slot);
  // The failed slot's Retry is the view's one primary action, unless the
  // inspector already leads with Continue or the outcome is unknown. After an
  // unknown outcome each slot's Retry sits in the inspector's slot list.
  const context = inspectorContext(job, counts, props.usage);
  const retry =
    slotCandidate(slot) === undefined &&
    slot.retryEligible &&
    context !== "unknown" ? (
      <>
        <RetryAction
          ctx={ctx}
          job={job}
          slot={slot}
          primary={context !== "continue" && slot.status !== "unknown"}
        />
        {note !== null && <p className="jobs-stage-note">{note}</p>}
      </>
    ) : undefined;
  return (
    <>
      <section className="jobs-focus" aria-label="Job detail">
        <JobBanners {...props} />
        <FocusHeader
          job={job}
          meta={jobMeta(job)}
          title={
            job.request.uiKit
              ? jobTitle(job)
              : job.request.prompt.split("\n")[0]
          }
          back={back}
        >
          <p className="jobs-focus-counts">
            <b>{counts.candidates.length}</b>{" "}
            {counts.candidates.length === 1 ? "PNG" : "PNGs"}
            {parts.map((part) => ` · ${part}`).join("")}
          </p>
          <ReuseRequest ctx={ctx} job={job} />
          <CancelJob
            key={job.id}
            jobs={ctx.jobs}
            projectId={ctx.projectId}
            job={job}
          />
          <JobImagesTabs ctx={ctx} job={job} images={props.images} />
        </FocusHeader>
        <PersistenceAlert job={job} />
        <JobStage
          ctx={ctx}
          job={job}
          slot={slot}
          counts={counts}
          viewStore={viewStore}
          actions={retry}
        />
        <SlotTray
          ctx={ctx}
          job={job}
          counts={counts}
          selectedSlotId={slot.id}
          review={false}
          onSelect={selectSlot}
        />
      </section>
      <SlotInspector {...props} />
    </>
  );
}
