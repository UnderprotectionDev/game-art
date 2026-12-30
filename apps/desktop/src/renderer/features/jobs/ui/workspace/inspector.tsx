import { motionReplacement } from "@gameartcraft/contracts";
import type { GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useRef } from "react";
import type { ReactNode } from "react";

import { ApprovalPlacement } from "../../../candidates/ui/approval-placement";
import { isRevisionEntry } from "../../../candidates/ui/import-session";
import type { PreparedSelection } from "../../../candidates/ui/prepared-selection";
import { referenceDisplayName } from "../../../styles/ui/profile-reference";
import {
  approvalFact,
  attemptHistory,
  candidateName,
  latestAttempt,
  paletteLockFact,
  pngFact,
  referenceCapacityChanged,
  shortCandidateId,
  shortJobId,
  slotCandidate,
  slotName,
  turnFact,
} from "../job-view-model";
import type { Attempt, Candidate, Fact, Slot } from "../job-view-model";
import { useRetrySlot } from "../retry-slot";
import type { ApprovalTrigger, JobsContext } from "./types";

export function InspectorShell({
  title,
  note,
  children,
  actions,
  footnote,
  comparing = false,
}: {
  title: ReactNode;
  note?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  footnote?: ReactNode;
  /** Judging a Candidate against its Reference images. */
  comparing?: boolean;
}) {
  const outlet = useRef<HTMLDivElement>(null);
  return (
    <ApprovalPlacement value={outlet}>
      <aside
        className="jobs-inspector approval-host"
        data-comparing={comparing || undefined}
        aria-label="Slot inspector"
      >
        <header className="jobs-inspector-header">
          <h3>{title}</h3>
          {note !== undefined && <span>{note}</span>}
        </header>
        <div className="jobs-inspector-body">{children}</div>
        {(actions !== undefined || footnote !== undefined) && (
          <footer className="jobs-inspector-actions">
            {actions}
            {footnote !== undefined && <p>{footnote}</p>}
          </footer>
        )}
        <div className="approval-outlet" ref={outlet} />
      </aside>
    </ApprovalPlacement>
  );
}

function FactTile({ fact }: { fact: Fact }) {
  return (
    <li className="jobs-fact" data-tone={fact.tone}>
      <span aria-hidden="true" className="jobs-tile-icon">
        {fact.mark}
      </span>
      <span>
        <span className="jobs-fact-label">{fact.label}</span>
        <strong>{fact.value}</strong>
      </span>
    </li>
  );
}

export function SlotFacts({ ctx, slot }: { ctx: JobsContext; slot: Slot }) {
  const paletteLock = paletteLockFact(slot);
  const candidate = slotCandidate(slot);
  const revisions = (ctx.generationRecords ?? [])
    .filter(isRevisionEntry)
    .filter((entry) => entry.sourceId === candidate?.sourceId);
  return (
    <ul className="jobs-facts" aria-label="Slot facts">
      <FactTile fact={pngFact(slot)} />
      <FactTile fact={turnFact(slot)} />
      {paletteLock && <FactTile fact={paletteLock} />}
      <FactTile fact={approvalFact(slot, ctx.approved, ctx.setAside)} />
      {revisions.map((entry) => (
        <FactTile
          key={entry.resultId}
          fact={{
            label: "Approved from this Source",
            value: `${referenceDisplayName(entry)}${entry.approvedCandidateResultId === undefined ? "" : ` · ${shortCandidateId({ resultId: entry.approvedCandidateResultId })}`}`,
            tone: "success",
            mark: "✓",
          }}
        />
      ))}
    </ul>
  );
}

function LogId({ attempt }: { attempt: Attempt }) {
  const short = `${attempt.id.slice(0, 4)}-${attempt.id.slice(4, 8)}`;
  return (
    <p className="jobs-log">
      <span>Log ID · {short}</span>
      <Button
        type="button"
        variant="ghost"
        className="jobs-text-action"
        aria-label={`Copy log ID ${attempt.id}`}
        onClick={() => {
          void navigator.clipboard?.writeText(attempt.id);
        }}
      >
        Copy
      </Button>
    </p>
  );
}

/** Recorded Attempt evidence; the journal keeps no event times. */
export function SlotHistory({ slot }: { slot: Slot }) {
  const attempt = latestAttempt(slot);
  if (attempt === undefined) {
    return null;
  }
  if (slotCandidate(slot)) {
    return (
      <section className="jobs-inspector-section" aria-label="History">
        <h4>History</h4>
        <ol className="jobs-history">
          {attemptHistory(attempt, slot).map((entry) => (
            <li key={entry.key}>
              <span
                aria-hidden="true"
                className="jobs-history-mark"
                data-tone={entry.tone}
                data-pending={entry.pending}
              >
                {entry.pending === true ? "" : entry.mark}
              </span>
              {entry.label}
            </li>
          ))}
        </ol>
        <LogId attempt={attempt} />
      </section>
    );
  }
  return (
    <section className="jobs-inspector-section" aria-label="Attempt history">
      <h4>Attempt history</h4>
      <ol className="jobs-attempts">
        {slot.attempts.map((recorded, index) => {
          const entries = attemptHistory(recorded, slot);
          const outcome = entries.at(-1);
          const latest = index === slot.attempts.length - 1;
          return (
            <li
              key={recorded.id}
              data-latest={latest && slot.attempts.length > 1}
            >
              <span className="jobs-attempt-id">Attempt {index + 1}</span>
              <span>
                {latest
                  ? outcome?.label
                  : `Attempt ${index + 1} · ${outcome?.label.toLowerCase() ?? ""}${
                      recorded.candidate === null
                        ? ""
                        : ` · ${shortCandidateId(recorded.candidate)} kept`
                    }`}
              </span>
            </li>
          );
        })}
      </ol>
      <LogId attempt={attempt} />
    </section>
  );
}

export function renderApproval(
  ctx: JobsContext,
  job: GenerationJob,
  slot: Slot,
  candidate: Candidate,
  trigger: ApprovalTrigger,
  selection?: PreparedSelection,
  png?: string
): ReactNode {
  return ctx.renderCandidateApproval?.(
    candidate,
    selection,
    latestAttempt(slot)?.terminal !== "completed",
    png,
    job.request.referenceRevisionId,
    {
      ...trigger,
      context: {
        location: `${shortJobId(job)} · ${slotName(slot)}`,
        defaultName: candidateName(job, slot),
        otherCandidates: job.slots.filter((other) => {
          const result = slotCandidate(other);
          return (
            result !== undefined &&
            other.id !== slot.id &&
            !ctx.approved.has(result.resultId) &&
            !ctx.setAside.has(result.resultId)
          );
        }).length,
        questionsBeside: true,
        ...trigger.context,
      },
    }
  );
}

export function OpenInEditor({
  ctx,
  job,
  slot,
  candidate,
  selection,
  requirePreview = false,
}: {
  requirePreview?: boolean;
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
  candidate: Candidate;
  selection?: PreparedSelection;
}) {
  const attempt = latestAttempt(slot);
  const ready = attempt?.terminal !== null && attempt?.terminal !== undefined;
  return (
    <Button
      type="button"
      variant="secondary"
      className="jobs-action"
      disabled={
        !ready ||
        (requirePreview && !selection) ||
        ctx.renderCandidateTools === undefined ||
        ctx.openEditor === undefined
      }
      onClick={() => {
        ctx.openEditor?.({
          jobId: job.id,
          slotId: slot.id,
          candidate,
          selection,
        });
      }}
    >
      Open in Editor
    </Button>
  );
}

/** Opens Generate with this job's prompt and settings; sends nothing. */
export function ReuseRequest({
  ctx,
  job,
}: {
  ctx: JobsContext;
  job: GenerationJob;
}) {
  const { openViews, reuseRequest } = ctx;
  const { view } = job.request;
  // A direction is made again from its character, never as a loose request.
  if (view !== undefined) {
    return (
      openViews && (
        <Button
          type="button"
          variant="secondary"
          size="compact"
          className="jobs-reuse"
          onClick={() => {
            openViews(view.characterAssetId);
          }}
        >
          Open views
        </Button>
      )
    );
  }
  if (!reuseRequest || job.canCancel || motionReplacement(job.request.motion)) {
    return null;
  }
  return (
    <Button
      type="button"
      variant="secondary"
      size="compact"
      className="jobs-reuse"
      title="Opens Generate with this prompt and settings. Nothing is sent yet."
      onClick={() => {
        reuseRequest(job);
      }}
    >
      {referenceCapacityChanged(job)
        ? "Choose references in Generate"
        : "Reuse request"}
    </Button>
  );
}

/** Takes the Candidate out of review, or brings it back. */
export function SetAsideAction({
  ctx,
  candidate,
}: {
  ctx: JobsContext;
  candidate: Candidate;
}) {
  const { changeSetAside } = ctx;
  if (!changeSetAside || ctx.approved.has(candidate.resultId)) {
    return null;
  }
  const aside = ctx.setAside.has(candidate.resultId);
  return (
    <Button
      type="button"
      variant="secondary"
      className="jobs-action"
      onClick={() => {
        changeSetAside([candidate.resultId], !aside);
      }}
    >
      {aside ? "Bring back" : "Set aside"}
    </Button>
  );
}

export function RetryAction({
  ctx,
  job,
  slot,
  primary,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
  primary: boolean;
}) {
  const { retry, error } = useRetrySlot(ctx.jobs, ctx.projectId);
  const attempt = latestAttempt(slot);
  if (!slot.retryEligible || attempt === undefined) {
    return null;
  }
  return (
    <>
      <Button
        type="button"
        variant={primary ? "default" : "secondary"}
        className="jobs-action"
        disabled={!ctx.canGenerate || job.cancelRequested || retry.isPending}
        onClick={() => {
          retry.mutate({
            projectId: ctx.projectId,
            jobId: job.id,
            slotId: slot.id,
            attemptId: attempt.id,
          });
        }}
      >
        {retry.isPending
          ? "Requesting retry…"
          : `Retry ${slotName(slot)} · 1 new AI request`}
      </Button>
      {retry.isError && <p role="alert">{error}</p>}
    </>
  );
}
