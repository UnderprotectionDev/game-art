import type { GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import { jobSettled, jobStatus, jobTitle, shortJobId } from "../job-view-model";
import type { JobCounts } from "../job-view-model";
import { SlotThumb } from "./slot-thumb";
import type { JobsContext } from "./types";

export type JobFilter = "active" | "all" | "reviewable" | "running";

export interface RailEntry {
  job: GenerationJob;
  counts: JobCounts;
}

function matchesFilter(entry: RailEntry, filter: JobFilter) {
  if (filter === "active") {
    return (
      entry.job.canCancel ||
      entry.counts.unknown.length > 0 ||
      entry.counts.failed.length > 0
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
  const running = entries.filter(
    ({ job }) => job.canCancel && !job.cancelRequested
  ).length;
  const decisions = entries.filter(
    ({ counts }) => counts.failed.length + counts.unknown.length > 0
  ).length;
  const parts: string[] = [];
  if (stopping > 0) {
    parts.push(`${stopping} cancelling`);
  }
  if (paused && running > 0) {
    parts.push("paused");
  } else if (running > 0) {
    parts.push(`${running} running`);
  }
  if (decisions > 0) {
    parts.push(`${decisions} need${decisions === 1 ? "s" : ""} you`);
  }
  return (
    parts.join(" · ") ||
    `${entries.length} ${entries.length === 1 ? "job" : "jobs"}`
  );
}

const filters: { id: JobFilter; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "all", label: "All" },
  { id: "reviewable", label: "Reviewable" },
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
}: {
  ctx: JobsContext;
  entries: RailEntry[];
  selectedJobId: string | null;
  filter: JobFilter;
  onFilter: (filter: JobFilter) => void;
  onSelect: (jobId: string) => void;
  onOverview: () => void;
}) {
  const visible = entries.filter(
    (entry) =>
      matchesFilter(entry, filter) ||
      (filter === "active" && entry.job.id === selectedJobId)
  );
  const selected = entries.find(({ job }) => job.id === selectedJobId);
  const outside = selected !== undefined && !matchesFilter(selected, filter);
  const filterLabel = filters.find(({ id }) => id === filter)?.label;
  return (
    <nav aria-label="Generation jobs" className="jobs-rail">
      <header className="jobs-rail-header">
        <h2>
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
        </h2>
        <span>{railSummary(entries, ctx.paused)}</span>
      </header>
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
            {label}{" "}
            <b>{entries.filter((entry) => matchesFilter(entry, id)).length}</b>
          </Button>
        ))}
      </div>
      {outside && (
        <output className="jobs-rail-empty" aria-label="Selected job filter">
          {shortJobId(selected.job)} is outside {filterLabel}. View it in All.
        </output>
      )}
      {filter === "reviewable" && (
        <p className="jobs-rail-empty">
          Saved results you can review, including Sources with approved
          editions.
        </p>
      )}
      <ol className="jobs-rail-list">
        {visible.map(({ job, counts }) => {
          const status = jobStatus(job, counts, ctx.paused);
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
                  <strong title={job.request.prompt}>{jobTitle(job)}</strong>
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
