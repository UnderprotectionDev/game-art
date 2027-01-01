import type { GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import {
  actionTitle,
  jobDirection,
} from "../../../characters/ui/clips/clip-direction";
import {
  jobSettled,
  jobStatus,
  jobTitle,
  openFailures,
  shortJobId,
  viewDecision,
} from "../job-view-model";
import type { JobCounts } from "../job-view-model";
import { SlotThumb } from "./slot-thumb";
import type { JobsContext } from "./types";

export type JobFilter = "active" | "all" | "reviewable" | "running";

export interface RailEntry {
  job: GenerationJob;
  counts: JobCounts;
  /** A newer job draws the same direction. */
  redrawn?: boolean;
}

/** How many failures still ask for a retry. */
export const failures = ({ counts, redrawn = false }: RailEntry) =>
  redrawn ? 0 : openFailures(counts).length;

function matchesFilter(entry: RailEntry, filter: JobFilter) {
  if (filter === "active") {
    return (
      entry.job.canCancel ||
      entry.counts.unapproved.length > 0 ||
      entry.counts.unknown.length > 0 ||
      failures(entry) > 0
    );
  }
  if (filter === "reviewable") {
    return entry.counts.unapproved.length > 0;
  }
  if (filter === "running") {
    return entry.job.canCancel;
  }
  return true;
}

function railSummary(entries: RailEntry[], paused: boolean) {
  if (entries.length === 0) {
    return "No jobs yet";
  }
  const stopping = entries.filter(
    ({ job }) => job.cancelRequested && job.canCancel
  ).length;
  const active = entries.filter(
    ({ job }) => job.canCancel && !job.cancelRequested
  );
  const running = paused ? 0 : active.filter(({ job }) => !job.paused).length;
  const decisions = entries.filter(
    (entry) =>
      failures(entry) +
        entry.counts.unknown.length +
        entry.counts.unapproved.length >
      0
  ).length;
  const parts: string[] = [];
  if (stopping > 0) {
    parts.push(`${stopping} cancelling`);
  }
  if (running > 0) {
    parts.push(`${running} running`);
  } else if (active.length > 0) {
    parts.push("paused");
  }
  if (decisions > 0) {
    parts.push(`${decisions} need${decisions === 1 ? "s" : ""} you`);
  }
  return (
    parts.join(" · ") ||
    `${entries.length} ${entries.length === 1 ? "job" : "jobs"}`
  );
}

/** "Knight walk" while no other job on the list has the same name. */
function railTitle(job: GenerationJob, entries: readonly RailEntry[]) {
  const direction = jobDirection(job);
  if (direction === undefined) {
    return jobTitle(job);
  }
  const title = actionTitle(direction);
  const shared = entries.some((other) => {
    const drawn = jobDirection(other.job);
    return (
      other.job.id !== job.id &&
      drawn !== undefined &&
      actionTitle(drawn) === title
    );
  });
  return shared ? jobTitle(job) : title;
}

const filters: { id: JobFilter; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "all", label: "All" },
  { id: "reviewable", label: "Review" },
  { id: "running", label: "Running" },
];

export function JobsRail({
  ctx,
  entries,
  selectedJobId,
  filter,
  onFilter,
  onSelect,
  onOverview,
  reskin = false,
}: {
  ctx: JobsContext;
  entries: RailEntry[];
  selectedJobId: string | null;
  filter: JobFilter;
  onFilter: (filter: JobFilter) => void;
  onSelect: (jobId: string) => void;
  onOverview: () => void;
  reskin?: boolean;
}) {
  const visibleFor = (id: JobFilter) =>
    entries.filter(
      (entry) =>
        matchesFilter(entry, id) ||
        (id === "active" && entry.job.id === selectedJobId)
    );
  const visible = reskin ? entries : visibleFor(filter);
  const selected = entries.find(({ job }) => job.id === selectedJobId);
  const outside = selected !== undefined && !visible.includes(selected);
  const filterLabel = filters.find(({ id }) => id === filter)?.label;
  return (
    <nav aria-label="Generation jobs" className="jobs-rail">
      <header className="jobs-rail-header">
        <h1>
          <Button
            type="button"
            variant="ghost"
            className="jobs-rail-home"
            aria-pressed={selectedJobId === null}
            aria-label="Jobs overview"
            onClick={onOverview}
          >
            Jobs
          </Button>
        </h1>
        <span>{railSummary(entries, ctx.paused)}</span>
      </header>
      {!reskin && (
        <div className="jobs-rail-filters">
          {filters.map(({ id, label }) => (
            <Button
              key={id}
              type="button"
              variant="ghost"
              className="jobs-filter"
              aria-pressed={filter === id}
              onClick={() => {
                onFilter(id);
              }}
            >
              {label} <b>{visibleFor(id).length}</b>
            </Button>
          ))}
        </div>
      )}
      {outside && (
        <output className="jobs-rail-empty" aria-label="Selected job filter">
          {shortJobId(selected.job)} is outside {filterLabel}. View it in All.
        </output>
      )}
      <ol className="jobs-rail-list">
        {visible.map(({ job, counts }) => {
          const status =
            viewDecision(job, counts) ?? jobStatus(job, counts, ctx.paused);
          return (
            <li key={job.id}>
              <Button
                type="button"
                variant="ghost"
                className="jobs-rail-row"
                aria-pressed={selectedJobId === job.id}
                data-settled={jobSettled(job, counts)}
                onClick={() => {
                  onSelect(job.id);
                }}
              >
                <span className="jobs-rail-title">
                  <strong title={job.request.prompt}>
                    {railTitle(job, visible)}
                  </strong>
                  <span>{shortJobId(job)}</span>
                </span>
                <span className="jobs-rail-slots">
                  <span className="jobs-rail-thumbnails">
                    {job.slots.map((slot) => (
                      <SlotThumb
                        key={slot.id}
                        ctx={ctx}
                        job={job}
                        slot={slot}
                      />
                    ))}
                  </span>
                  <span className="jobs-rail-status" data-tone={status.tone}>
                    {status.label}
                  </span>
                </span>
              </Button>
            </li>
          );
        })}
      </ol>
      {visible.length === 0 && entries.length > 0 && (
        <p className="jobs-rail-empty">
          {filter === "active" && "No active jobs. Completed work is in All."}
          {filter === "running" && "No running jobs."}
          {filter === "reviewable" && "Nothing to review."}{" "}
          <Button
            type="button"
            variant="link"
            size={null}
            onClick={() => {
              onFilter("all");
            }}
          >
            Show all jobs
          </Button>
        </p>
      )}
    </nav>
  );
}
