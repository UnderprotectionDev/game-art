// Throwaway state workbench: Jobs fixtures shared by the rail and detail scenes.
import type { GenerationJob } from "@gameartcraft/contracts";
import { Store } from "@tanstack/react-store";

import { jobCounts } from "../../jobs/ui/job-view-model";
import type { RailEntry } from "../../jobs/ui/workspace/jobs-rail";
import type { JobsContext } from "../../jobs/ui/workspace/types";
import {
  PROJECT_ID,
  attempt,
  done,
  failed,
  imageHandlers,
  job,
  remember,
  running,
  slot,
  waiting,
} from "../fixtures";
import { mockCore, pending } from "../mock-core";
import type { Handlers } from "../mock-core";

export function jobsContext(
  key: string,
  options: {
    paused?: boolean;
    approved?: Set<string>;
    canGenerate?: boolean;
    handlers?: Handlers;
  } = {}
): JobsContext {
  const core = mockCore(
    {
      ...imageHandlers(),
      "jobs.retry": pending,
      ...options.handlers,
    },
    key
  );
  return {
    active: true,
    revisions: new Map(),
    reviewed: new Store({}),
    jobs: core.jobs,
    editing: core.editing,
    projectId: PROJECT_ID,
    canGenerate: options.canGenerate ?? true,
    connected: true,
    paused: options.paused ?? false,
    approved: options.approved ?? new Set(),
    setAside: new Set(),
  };
}

export const entries = (jobs: GenerationJob[], approved = new Set<string>()) =>
  jobs.map((entry): RailEntry => ({
    job: entry,
    counts: jobCounts(entry, approved),
  }));

/** One job per row state, named the way the rail labels it. */
const rowJobs = remember([
  job("Forest ranger idle pose, side view, green hood", [
    done(1),
    running(2),
    waiting(3),
    waiting(4),
  ]),
  job("Treasure chest opening, gold glow", [running(1)]),
  job("Mushroom villager set, four colorways", [
    waiting(1),
    waiting(2),
    waiting(3),
    waiting(4),
  ]),
  job("Snow owl familiar, perched, front view", [
    done(1, "potion"),
    waiting(2),
    waiting(3),
  ]),
  job(
    "Lava slime enemy, bounce cycle",
    [done(1, "potion"), running(2), slot(3, "cancelled"), slot(4, "cancelled")],
    { cancelRequested: true, canCancel: true }
  ),
  job("Knight hero, idle, facing right", [
    done(1),
    done(2),
    done(3, "potion"),
    done(4, "tree"),
  ]),
  job("Oak tree tileset prop", [done(1, "tree"), done(2, "tree")]),
  job("Health potion icon, red glass", [
    done(1, "potion"),
    done(2, "potion"),
    failed(3),
    done(4, "potion"),
  ]),
  job("Goblin archer, attack frame", [failed(1), failed(2, "timeout")]),
  job("Iron sword inventory icon", [
    slot(1, "failed", [attempt({ terminal: "completed" })], true),
  ]),
  job("Ghost lantern, floating", [
    done(1),
    slot(2, "unknown", [attempt({ terminal: "unknown" })], true),
  ]),
  job("Wooden bridge segment", [slot(1, "cancelled"), slot(2, "cancelled")]),
  job("Fire mage casting, side view", [
    slot(1, "candidateAwaitingTurn", [attempt({ art: "knight" })]),
  ]),
  job("Crystal cave entrance with glowing mushrooms", [
    slot(2, "candidateTurnIncomplete", [
      attempt({ art: "tree", terminal: "interrupted" }),
    ]),
    slot(3, "candidateTurnIncomplete", [
      attempt({ art: "tree", terminal: "interrupted" }),
    ]),
  ]),
  job("Cliffside castle at dusk, painterly key art", [done(1, "hd")], {
    art: "hd",
  }),
  job(
    "Kristal mağara girişi için parlayan mantar kümeleri ve sarkıtlar arka plan öğesi",
    [done(1, "tree"), done(2, "tree"), running(3)],
    { size: 64, style: "Ormancı 16-bit", palette: "Orman gecesi" }
  ),
]);

export const [
  drawing,
  runningSingle,
  queued,
  pausedJob,
  stopping,
  reviewable,
  settled,
  oneFailed,
  severalFailed,
  pngError,
  unknownJob,
  cancelled,
  turnOpen,
  turnsCutOff,
  hdJob,
  longTitle,
] = rowJobs;

export const settledApproved = new Set(
  settled.slots.flatMap((entry) =>
    entry.attempts.flatMap((item) =>
      item.candidate ? [item.candidate.resultId] : []
    )
  )
);

/** A typical project journal: newest first, every kind of row once. */
export const typicalJobs = [
  longTitle,
  drawing,
  stopping,
  reviewable,
  oneFailed,
  unknownJob,
  turnOpen,
  severalFailed,
  settled,
  hdJob,
  cancelled,
  pngError,
];

const prompts = [
  "Bat enemy, flap cycle frame",
  "Stone golem boss, idle",
  "Campfire, animated flame frame",
  "Wooden signpost, blank",
  "Frog merchant with backpack",
  "Ice spike trap",
  "Pirate parrot companion",
  "Desert cactus cluster",
];
/** A long-running project: 40 settled or reviewable jobs. */
export const longJobs = remember(
  Array.from({ length: 40 }, (_, index) =>
    job(`${prompts[index % prompts.length]} · v${Math.floor(index / 8) + 1}`, [
      done(1, index % 3 === 0 ? "tree" : "knight"),
      done(2, "potion"),
      index % 5 === 0 ? failed(3) : done(3),
      done(4, "tree"),
    ])
  )
);
