// Throwaway state workbench: one job's detail (stage, tray and slot inspector).
import type { GenerationJob, UsageLimit } from "@gameartcraft/contracts";
import { Store } from "@tanstack/react-store";
import { useMemo, useState } from "react";

import { jobCounts } from "../../jobs/ui/job-view-model";
import { JobDetail } from "../../jobs/ui/workspace/job-detail";
import type { StageView } from "../../jobs/ui/workspace/job-stage";
import { JobsRail } from "../../jobs/ui/workspace/jobs-rail";
import {
  attempt,
  done,
  failed,
  job,
  remember,
  running,
  slot,
  waiting,
} from "../fixtures";
import { fail, pending } from "../mock-core";
import type { Handlers } from "../mock-core";
import { staticAction } from "../play";
import type { Scene, StateDef } from "../workbench";
import {
  entries,
  hdJob,
  jobsContext,
  longTitle,
  reviewable,
  settled,
  settledApproved,
  stopping,
  turnOpen,
  turnsCutOff,
  typicalJobs,
  unknownJob,
} from "./jobs-shared";

const [
  retrying,
  pausedLimit,
  failedExplicit,
  toolUnavailable,
  timedOut,
  cutOff,
  stoppedAtLimit,
  invalidPng,
  cancelledJob,
  persistence,
  journalLocked,
  queuedBehind,
] = remember([
  job("Goblin archer, attack frame", [
    done(1),
    slot(2, "running", [attempt({ terminal: "failed" }), attempt()], false),
  ]),
  job(
    "Snow owl familiar, perched, front view",
    [done(1, "potion"), waiting(2), waiting(3)],
    { paused: true }
  ),
  job("Health potion icon, red glass", [done(1, "potion"), failed(2)]),
  job("Iron shield icon, round", [failed(1, "toolUnavailable")]),
  job("Bat enemy, flap cycle frame", [done(1), failed(2, "timeout")]),
  job("Frog merchant with backpack", [failed(1, "interrupted"), done(2)]),
  job("Ice spike trap", [failed(1, "usageLimit")]),
  job("Iron sword inventory icon", [
    slot(1, "failed", [attempt({ terminal: "completed" })], true),
  ]),
  job("Wooden bridge segment", [
    slot(1, "cancelled", [attempt({ terminal: "cancelled" })]),
    slot(2, "cancelled"),
  ]),
  job("Campfire, animated flame frame", [done(1), failed(2)], {
    persistenceFailure: {
      error: "ARTIFACT_UNAVAILABLE",
      slotId: null,
      attemptId: null,
      retrying: false,
    },
  }),
  job("Lantern keeper, front view", [done(1), waiting(2)]),
  job("Forest ranger idle pose, side view, green hood", [
    done(1),
    running(2),
    waiting(3),
    waiting(4),
  ]),
]);

persistence.persistenceFailure = {
  error: "ARTIFACT_UNAVAILABLE",
  slotId: persistence.slots[1].id,
  attemptId: persistence.slots[1].attempts[0].id,
  retrying: false,
};

journalLocked.persistenceFailure = {
  error: "JOURNAL_UNAVAILABLE",
  slotId: journalLocked.slots[0].id,
  attemptId: journalLocked.slots[0].attempts[0].id,
  retrying: true,
};

const availableUsage: UsageLimit = { state: "available" };
const noApprovals = new Set<string>();

function Detail({
  stateId,
  target,
  slotIndex,
  usage = availableUsage,
  approved = noApprovals,
  canGenerate = true,
  handlers,
  image = "prepared",
}: {
  stateId: string;
  target: GenerationJob;
  slotIndex: number;
  usage?: UsageLimit;
  approved?: Set<string>;
  canGenerate?: boolean;
  handlers?: Handlers;
  image?: StageView["image"];
}) {
  const paused = usage.state !== "available";
  const ctx = useMemo(
    () =>
      jobsContext(stateId, {
        paused,
        approved,
        canGenerate: canGenerate && !paused,
        handlers,
      }),
    [stateId, paused, approved, canGenerate, handlers]
  );
  const viewStore = useMemo(
    () => new Store<StageView>({ image, zoom: "fit" }),
    [image]
  );
  const jobs = typicalJobs.includes(target)
    ? typicalJobs
    : [target, ...typicalJobs];
  const rail = entries(jobs, approved);
  const [slotId, setSlotId] = useState(target.slots[slotIndex]?.id);
  const current =
    target.slots.find((entry) => entry.id === slotId) ?? target.slots[0];
  const waitingEntries = rail.filter(
    (entry) => entry.counts.waiting.length > 0 && (paused || entry.job.paused)
  );
  return (
    <div className="jobs-workspace" data-layout="detail">
      <JobsRail
        ctx={ctx}
        entries={rail}
        selectedJobId={target.id}
        filter="all"
        onFilter={staticAction}
        onSelect={staticAction}
        onOverview={staticAction}
      />
      <JobDetail
        ctx={ctx}
        job={target}
        counts={jobCounts(target, approved)}
        slot={current}
        usage={usage}
        waiting={{
          count: waitingEntries.reduce(
            (total, entry) => total + entry.counts.waiting.length,
            0
          ),
          job: waitingEntries[0]?.job,
        }}
        reviewAttempt={staticAction}
        selectSlot={setSlotId}
        openReview={staticAction}
        back={staticAction}
        viewStore={viewStore}
      />
    </div>
  );
}

const state = (
  group: string,
  id: string,
  label: string,
  props: Omit<Parameters<typeof Detail>[0], "stateId">
): StateDef => ({
  id,
  label,
  group,
  render: () => <Detail stateId={id} {...props} />,
});

const resetIn2h = Math.floor(Date.now() / 1000) + 2 * 3600 + 14 * 60;

export const jobDetailScene: Scene = {
  id: "job-detail",
  title: "Job detail",
  width: 1440,
  height: 818,
  states: [
    state("Checked PNG", "prepared", "Prepared preview", {
      target: reviewable,
      slotIndex: 0,
    }),
    state("Checked PNG", "preview-loading", "Preparing preview", {
      target: reviewable,
      slotIndex: 1,
      handlers: { "editing.previewPixelGrid": pending },
    }),
    state("Checked PNG", "preview-failed", "Preview unavailable", {
      target: reviewable,
      slotIndex: 2,
      handlers: { "editing.previewPixelGrid": fail("ARTIFACT_UNAVAILABLE") },
    }),
    state("Checked PNG", "source", "Source image", {
      target: reviewable,
      slotIndex: 3,
      image: "source",
    }),
    state("Checked PNG", "approved", "Approved", {
      target: settled,
      slotIndex: 0,
      approved: settledApproved,
    }),
    state("Checked PNG", "turn-open", "Turn still open", {
      target: turnOpen,
      slotIndex: 0,
    }),
    state("Checked PNG", "turn-cut-off", "Turn cut off", {
      target: turnsCutOff,
      slotIndex: 0,
    }),
    state("Checked PNG", "hd", "HD candidate", {
      target: hdJob,
      slotIndex: 0,
    }),
    state("Checked PNG", "long-title", "Long title + Art Direction", {
      target: longTitle,
      slotIndex: 0,
    }),
    state("In progress", "drawing", "Drawing", {
      target: queuedBehind,
      slotIndex: 1,
    }),
    state("In progress", "retrying", "Retrying (attempt 2)", {
      target: retrying,
      slotIndex: 1,
    }),
    state("In progress", "queued", "Queued", {
      target: queuedBehind,
      slotIndex: 2,
    }),
    state("In progress", "stopping", "Cancelling", {
      target: stopping,
      slotIndex: 1,
    }),
    state("Usage limit", "limit-waiting", "Waiting at the limit", {
      target: pausedLimit,
      slotIndex: 1,
      usage: { state: "blocked", resetsAt: resetIn2h },
    }),
    state("Usage limit", "limit-continue", "Continue required", {
      target: pausedLimit,
      slotIndex: 1,
      usage: { state: "awaitingContinuation" },
    }),
    state("Usage limit", "unsent", "Not sent, AI available", {
      target: pausedLimit,
      slotIndex: 1,
    }),
    state("No PNG", "failed", "Image tool failed", {
      target: failedExplicit,
      slotIndex: 1,
    }),
    state("No PNG", "failed-offline", "Failed, AI unavailable", {
      target: failedExplicit,
      slotIndex: 1,
      canGenerate: false,
    }),
    state("No PNG", "tool-unavailable", "Image tool unavailable", {
      target: toolUnavailable,
      slotIndex: 0,
    }),
    state("No PNG", "timeout", "Turn timed out", {
      target: timedOut,
      slotIndex: 1,
    }),
    state("No PNG", "cut-off", "Turn cut off", {
      target: cutOff,
      slotIndex: 0,
    }),
    state("No PNG", "stopped-at-limit", "Stopped at usage limit", {
      target: stoppedAtLimit,
      slotIndex: 0,
    }),
    state("No PNG", "png-invalid", "PNG unavailable", {
      target: invalidPng,
      slotIndex: 0,
    }),
    state("No PNG", "unknown", "Outcome unknown", {
      target: unknownJob,
      slotIndex: 1,
    }),
    state("No PNG", "cancelled", "Cancelled", {
      target: cancelledJob,
      slotIndex: 0,
    }),
    state("Job", "persistence", "Journal write failed", {
      target: persistence,
      slotIndex: 1,
    }),
    state("Job", "journal-locked", "Journal locked, PNG kept", {
      target: journalLocked,
      slotIndex: 0,
    }),
  ],
};
