// Throwaway state workbench: the Jobs rail and its job rows.
import type { GenerationJob } from "@gameartcraft/contracts";
import { useState } from "react";

import { JobsRail } from "../../jobs/ui/workspace/jobs-rail";
import type { JobFilter } from "../../jobs/ui/workspace/jobs-rail";
import type { Scene, StateDef } from "../workbench";
import {
  cancelled,
  drawing,
  entries,
  hdJob,
  jobsContext,
  longJobs,
  longTitle,
  oneFailed,
  pausedJob,
  pngError,
  queued,
  reviewable,
  runningSingle,
  settled,
  settledApproved,
  severalFailed,
  stopping,
  turnOpen,
  turnsCutOff,
  typicalJobs,
  unknownJob,
} from "./jobs-shared";

const noApprovals = new Set<string>();

function Rail({
  stateId,
  jobs,
  paused = false,
  approved = noApprovals,
  selected = null,
  filter: initialFilter = "all",
}: {
  stateId: string;
  jobs: GenerationJob[];
  paused?: boolean;
  approved?: Set<string>;
  selected?: string | null;
  filter?: JobFilter;
}) {
  const [filter, setFilter] = useState(initialFilter);
  const [selectedJobId, setSelectedJobId] = useState(selected);
  return (
    <div className="jobs-workspace" data-layout="overview">
      <JobsRail
        ctx={jobsContext(stateId, { paused, approved })}
        entries={entries(jobs, approved)}
        selectedJobId={selectedJobId}
        filter={filter}
        onFilter={setFilter}
        onSelect={setSelectedJobId}
        onOverview={() => {
          setSelectedJobId(null);
        }}
      />
      <div className="jobs-overview-column" />
    </div>
  );
}

const row = (
  id: string,
  label: string,
  jobs: GenerationJob[],
  extra: Partial<Parameters<typeof Rail>[0]> = {}
): StateDef => ({
  id,
  label,
  group: "Job row",
  render: () => <Rail stateId={id} jobs={jobs} {...extra} />,
});

const list = (
  id: string,
  label: string,
  jobs: GenerationJob[],
  extra: Partial<Parameters<typeof Rail>[0]> = {}
): StateDef => ({
  id,
  label,
  group: "Rail",
  render: () => <Rail stateId={id} jobs={jobs} {...extra} />,
});

export const jobsRailScene: Scene = {
  id: "jobs-rail",
  title: "Jobs rail",
  width: 264,
  height: 818,
  states: [
    list("empty", "No jobs yet", []),
    list("typical", "Typical journal (12)", typicalJobs, {
      approved: settledApproved,
    }),
    list("selected", "Selected job", typicalJobs, {
      approved: settledApproved,
      selected: typicalJobs[3].id,
    }),
    list("long", "Long journal (40)", longJobs),
    list(
      "usage-paused",
      "Usage limit, jobs paused",
      [pausedJob, ...typicalJobs],
      {
        paused: true,
        approved: settledApproved,
      }
    ),
    list("filter-reviewable", "Filter: Reviewable", typicalJobs, {
      approved: settledApproved,
      filter: "reviewable",
    }),
    list(
      "filter-running-empty",
      "Filter: Running, none",
      [settled, cancelled],
      {
        approved: settledApproved,
        filter: "running",
      }
    ),
    row("row-running", "Running", [runningSingle]),
    row("row-drawing", "Drawing, more queued", [drawing]),
    row("row-queued", "Queued", [queued]),
    row("row-paused", "Waiting at usage limit", [pausedJob], { paused: true }),
    row("row-stopping", "Stopping", [stopping]),
    row("row-reviewable", "Done, to review", [reviewable]),
    row("row-settled", "Settled (all approved)", [settled], {
      approved: settledApproved,
    }),
    row("row-one-failed", "One slot failed", [oneFailed]),
    row("row-several-failed", "Several failed", [severalFailed]),
    row("row-png-error", "PNG error", [pngError]),
    row("row-unknown", "Outcome unknown", [unknownJob]),
    row("row-cancelled", "Cancelled", [cancelled]),
    row("row-turn-open", "Turn open", [turnOpen]),
    row("row-turns-cut-off", "Turns cut off", [turnsCutOff]),
    row("row-hd", "HD job", [hdJob]),
    row("row-long-title", "Long title + Art Direction", [longTitle]),
  ],
};
