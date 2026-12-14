import type { GenerationJob, UsageLimit } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import {
  jobTitle,
  pixelTarget,
  shortJobId,
  slotCandidate,
  slotName,
  slotNames,
  targetLabel,
} from "../job-view-model";
import type { Slot, Tone } from "../job-view-model";
import type { RailEntry } from "./jobs-rail";
import { CandidateThumb } from "./slot-thumb";
import type { JobsContext } from "./types";

function JobsEmpty({ openComposer }: { openComposer?: () => void }) {
  return (
    <div className="jobs-empty">
      <span aria-hidden="true" className="jobs-empty-icon">
        ▤
      </span>
      <h3>Your next asset starts here</h3>
      <p>
        Jobs appear here after you generate artwork. You can keep working while
        requests run.
      </p>
      <Button
        type="button"
        className="jobs-empty-action"
        onClick={openComposer}
      >
        Generate artwork
      </Button>
    </div>
  );
}

function ReadyCard({
  ctx,
  entry,
  open,
}: {
  ctx: JobsContext;
  entry: RailEntry;
  open: (slot: Slot) => void;
}) {
  const { job, counts } = entry;
  const newest = counts.unapproved.at(-1);
  const candidate = newest ? slotCandidate(newest) : undefined;
  if (!newest || !candidate) {
    return null;
  }
  const target = pixelTarget(job);
  const scale = target
    ? Math.max(1, Math.floor(160 / Math.max(target.width, target.height)))
    : undefined;
  const drawing = counts.running.length + counts.waiting.length;
  return (
    <li>
      <Button
        type="button"
        variant="ghost"
        className="jobs-ready-card"
        aria-label={`Review ${jobTitle(job)}`}
        onClick={() => {
          open(newest);
        }}
      >
        <span className="jobs-ready-image">
          <CandidateThumb ctx={ctx} jobId={job.id} candidate={candidate} />
          <span className="jobs-scrim-tag">{slotName(newest)} · newest</span>
          {target && (
            <span className="jobs-scrim-tag" data-end>
              {targetLabel(job)}
              {scale !== undefined && ` · ${scale}×`}
            </span>
          )}
        </span>
        <span className="jobs-ready-body">
          <span className="jobs-ready-title">
            <strong>{jobTitle(job)}</strong>
            <span>{shortJobId(job)}</span>
          </span>
          <span className="jobs-ready-meta">
            <b>{counts.unapproved.length} to review</b>
            <span>
              {drawing > 0
                ? `${drawing} still drawing`
                : slotNames(counts.unapproved)}
            </span>
          </span>
        </span>
      </Button>
    </li>
  );
}

function DecisionItem({
  entry,
  open,
}: {
  entry: RailEntry;
  open: (slot: Slot) => void;
}) {
  const { job, counts } = entry;
  const unknown = counts.unknown.length > 0;
  const slots = unknown ? counts.unknown : counts.failed;
  const [first] = slots;
  if (first === undefined) {
    return null;
  }
  const names = slotNames(slots);
  const checked = counts.candidates;
  let action = `View ${names.replace(", ", " and ")}`;
  if (!unknown) {
    action = slots.length === 1 ? "View failed slot" : "View failed slots";
  }
  return (
    <li className="jobs-decision" data-tone={unknown ? "info" : "danger"}>
      <span aria-hidden="true" className="jobs-tile-icon">
        {unknown ? "?" : "!"}
      </span>
      <div>
        <strong>
          {jobTitle(job)} · {names}
        </strong>
        <p>
          {unknown
            ? `No terminal result was recorded for ${names}. Nothing was sent again.`
            : "The image tool failed. A retry would be a new AI request."}
        </p>
        <span className="jobs-chips">
          {checked.length > 0 && (
            <span className="jobs-chip" data-tone="review">
              {slotNames(checked)} PNG checked
            </span>
          )}
          <span className="jobs-chip" data-tone={unknown ? "info" : "danger"}>
            {names} {unknown ? "unknown" : "failed"}
          </span>
        </span>
        <Button
          type="button"
          variant="secondary"
          size="compact"
          onClick={() => {
            open(first);
          }}
        >
          {action}
        </Button>
      </div>
    </li>
  );
}

const meterTone: Partial<Record<Slot["status"], Tone>> = {
  running: "data",
  candidateAwaitingTurn: "review",
  succeeded: "review",
  candidateTurnIncomplete: "review",
  failed: "danger",
  preparationFailed: "danger",
  unknown: "info",
};

function meterLabel(slot: Slot) {
  if (slotCandidate(slot)) {
    return `${slotName(slot)} PNG ✓`;
  }
  const labels: Partial<Record<Slot["status"], string>> = {
    running: "drawing",
    waiting: "waiting",
    cancelled: "cancelled",
    unknown: "unknown",
  };
  return `${slotName(slot)} ${labels[slot.status] ?? "failed"}`;
}

function RunningNow({
  entry,
  openJob,
}: {
  entry?: RailEntry;
  openJob: (jobId: string) => void;
}) {
  return (
    <section className="jobs-panel" aria-label="Running now">
      <header>
        <h3>Running now</h3>
        {entry && (
          <span className="jobs-panel-note">
            {jobTitle(entry.job)} · {shortJobId(entry.job)}
          </span>
        )}
        {entry && (
          <Button
            type="button"
            variant="ghost"
            className="jobs-text-action"
            onClick={() => {
              openJob(entry.job.id);
            }}
          >
            Open job
          </Button>
        )}
      </header>
      {entry ? (
        <ol className="jobs-meter">
          {entry.job.slots.map((slot) => (
            <li key={slot.id} data-tone={meterTone[slot.status]}>
              <i aria-hidden="true" />
              {meterLabel(slot)}
            </li>
          ))}
        </ol>
      ) : (
        <p className="jobs-panel-text">No job is sending requests.</p>
      )}
    </section>
  );
}

function usageText(usage: UsageLimit | undefined, connected: boolean) {
  if (usage?.state === "blocked") {
    return "Usage limit reached. New requests and retries are paused.";
  }
  if (usage?.state === "awaitingContinuation") {
    return "Usage limit cleared. Waiting slots need your confirmation.";
  }
  return connected ? "AI is available. No usage limit reported." : null;
}

function AiRequests({
  jobs,
  usage,
  connected,
}: {
  jobs: GenerationJob[];
  usage: UsageLimit | undefined;
  connected: boolean;
}) {
  const slots = jobs.flatMap((job) => job.slots);
  const sent = slots.reduce((total, slot) => total + slot.attempts.length, 0);
  const retries = slots.reduce(
    (total, slot) => total + Math.max(0, slot.attempts.length - 1),
    0
  );
  const message = usageText(usage, connected);
  return (
    <section className="jobs-panel" aria-label="AI requests">
      <header>
        <h3>AI requests</h3>
        <span className="jobs-panel-note">this project</span>
      </header>
      <p className="jobs-requests">
        <b>{sent}</b>
        <span>
          sent from this Mac · {retries} {retries === 1 ? "retry" : "retries"}
        </span>
      </p>
      {message !== null && <p className="jobs-panel-text">{message}</p>}
    </section>
  );
}

interface ActivityRow {
  key: string;
  label: string;
  tone: Tone;
  mark: string;
  job: GenerationJob;
}

function jobActivity(entry: RailEntry, approved: ReadonlySet<string>) {
  const { job, counts } = entry;
  const title = jobTitle(job);
  const rows: ActivityRow[] = [];
  const add = (key: string, label: string, tone: Tone, mark: string) => {
    rows.push({ key: `${job.id}:${key}`, label, tone, mark, job });
  };
  const approvedCount = counts.candidates.filter((slot) => {
    const candidate = slotCandidate(slot);
    return candidate !== undefined && approved.has(candidate.resultId);
  }).length;
  if (approvedCount > 0) {
    add(
      "approved",
      `${title} · ${approvedCount} Candidate${approvedCount === 1 ? "" : "s"} approved`,
      "success",
      "✓"
    );
  }
  if (counts.unknown.length > 0) {
    add(
      "unknown",
      `${title} · ${slotNames(counts.unknown)} outcome unknown`,
      "info",
      "?"
    );
  }
  for (const slot of counts.failed) {
    add(
      slot.id,
      `${title} · ${slotName(slot)} image tool failed`,
      "danger",
      "!"
    );
  }
  if (counts.cancelled.length > 0) {
    add(
      "cancelled",
      counts.candidates.length > 0
        ? `${title} · cancelled after ${slotNames(counts.candidates)}`
        : `${title} · cancelled`,
      "muted",
      "–"
    );
  }
  if (counts.unapproved.length > 0) {
    add(
      "checked",
      `${title} · ${slotNames(counts.unapproved)} PNG checked`,
      "review",
      "◆"
    );
  }
  add(
    "started",
    `${title} · ${job.slots.length} ${job.slots.length === 1 ? "slot" : "slots"} started`,
    "data",
    "◌"
  );
  return rows;
}

export function JobsOverview({
  ctx,
  entries,
  projectName,
  usage,
  openComposer,
  openSlot,
  openJob,
}: {
  ctx: JobsContext;
  entries: RailEntry[];
  projectName: string;
  usage: UsageLimit | undefined;
  openComposer?: () => void;
  openSlot: (jobId: string, slot: Slot, review: boolean) => void;
  openJob: (jobId: string) => void;
}) {
  const slotCount = entries.reduce(
    (total, { job }) => total + job.slots.length,
    0
  );
  const ready = entries.filter(({ counts }) => counts.unapproved.length > 0);
  const readyCount = ready.reduce(
    (total, { counts }) => total + counts.unapproved.length,
    0
  );
  const decisions = entries.filter(
    ({ counts }) => counts.failed.length + counts.unknown.length > 0
  );
  const decisionSlots = decisions.reduce(
    (total, { counts }) => total + counts.failed.length + counts.unknown.length,
    0
  );
  const running = entries.find(({ job }) => job.canCancel);
  const activity = entries
    .flatMap((entry) => jobActivity(entry, ctx.approved))
    .slice(0, 7);
  return (
    <section className="jobs-overview" aria-labelledby="jobs-overview-title">
      <header className="jobs-overview-header">
        <div>
          <h2 id="jobs-overview-title">Overview</h2>
          <p>
            {projectName} · {entries.length}{" "}
            {entries.length === 1 ? "job" : "jobs"} · {slotCount}{" "}
            {slotCount === 1 ? "slot" : "slots"}
          </p>
        </div>
        {entries.length > 0 && (
          <Button type="button" size="compact" onClick={openComposer}>
            Generate
          </Button>
        )}
      </header>
      {entries.length === 0 ? (
        <JobsEmpty openComposer={openComposer} />
      ) : (
        <div className="jobs-overview-body">
          <div className="jobs-overview-main">
            <section className="jobs-panel" aria-label="Ready to review">
              <header>
                <h3>Ready to review · {readyCount}</h3>
                <span className="jobs-panel-note">
                  in {ready.length} {ready.length === 1 ? "job" : "jobs"} ·
                  newest image per job
                </span>
              </header>
              {ready.length === 0 ? (
                <p className="jobs-panel-text">
                  Nothing to review. Checked PNGs appear here.
                </p>
              ) : (
                <ol className="jobs-ready">
                  {ready.slice(0, 3).map((entry) => (
                    <ReadyCard
                      key={entry.job.id}
                      ctx={ctx}
                      entry={entry}
                      open={(slot) => {
                        openSlot(entry.job.id, slot, true);
                      }}
                    />
                  ))}
                </ol>
              )}
            </section>
            <section
              className="jobs-panel jobs-activity-panel"
              aria-label="Recent activity"
            >
              <header>
                <h3>Recent activity</h3>
                <span className="jobs-panel-note">newest job first</span>
              </header>
              <ol className="jobs-activity">
                {activity.map((row) => (
                  <li key={row.key}>
                    <span
                      aria-hidden="true"
                      className="jobs-history-mark"
                      data-tone={row.tone}
                    >
                      {row.mark}
                    </span>
                    <span>{row.label}</span>
                    <span>{shortJobId(row.job)}</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
          <div className="jobs-overview-status">
            <section
              className="jobs-panel jobs-decisions-panel"
              aria-label="Needs a decision"
            >
              <header>
                <h3>Needs a decision · {decisionSlots}</h3>
                <span className="jobs-panel-note">newest job first</span>
              </header>
              {decisions.length === 0 ? (
                <p className="jobs-panel-text">
                  No failed or unknown slots. Nothing needs a decision.
                </p>
              ) : (
                <ol className="jobs-decisions">
                  {decisions.map((entry) => (
                    <DecisionItem
                      key={entry.job.id}
                      entry={entry}
                      open={(slot) => {
                        openSlot(entry.job.id, slot, false);
                      }}
                    />
                  ))}
                </ol>
              )}
            </section>
            <RunningNow entry={running} openJob={openJob} />
            <AiRequests
              jobs={entries.map(({ job }) => job)}
              usage={usage}
              connected={ctx.connected}
            />
          </div>
        </div>
      )}
    </section>
  );
}
