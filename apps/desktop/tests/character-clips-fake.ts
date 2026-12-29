import type {
  ActionClips,
  ClipAsset,
  CodexDiagnosis,
  DirectionClip,
  Facing,
  GenerationJob,
  Project,
  ViewRejection,
} from "@gameartcraft/contracts";
import { clipMatchSchema, motionClipOptions } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/character-clips.json";
import {
  approvedView,
  characterAssetId,
  characterRevisionId,
  fakeViews,
  plan,
} from "./character-view-jobs-fake";
import type { Client } from "./character-view-jobs-fake";
import { fakeClip, pictureHash } from "./clip-editor-fake";
import { projectId, slots, uuid } from "./tileset-core";

export const ring: readonly Facing[] = [
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
  "nw",
];
const png = "data:image/png;base64,AA==";
const spot = (facing: Facing) => ring.indexOf(facing);

export const clipAssetId = (facing: Facing) => uuid(`c1a${spot(facing)}`);
export const clipRevisionId = (facing: Facing) => uuid(`c1e${spot(facing)}`);
export const clipJobId = (facing: Facing) => uuid(`c1b${spot(facing)}`);
export const clipResultId = (facing: Facing) => uuid(`c1c${spot(facing)}`);
export const viewRevisionId = (facing: Facing) => {
  const view = approvedView(facing);
  return view.state === "approved" ? view.revision.revisionId : "";
};

export const approvedClip = (facing: Facing, frames = 6): DirectionClip => ({
  facing,
  approved: {
    assetId: clipAssetId(facing),
    revision: {
      revisionId: clipRevisionId(facing),
      number: 1,
      frames,
      lengthMs: frames * 80,
    },
    groundY: 60,
  },
  pending: null,
});
export const wrongFacing: ViewRejection = {
  reason: { kind: "facing" },
  note: "He is seen from the side.",
};
export const rejectedClip = (
  facing: Facing,
  rejection: ViewRejection | null = wrongFacing
): DirectionClip => ({
  facing,
  approved: null,
  pending: {
    state: "rejected",
    jobId: clipJobId(facing),
    resultId: clipResultId(facing),
    plan,
    rejection,
  },
});
export const clipInReview = (facing: Facing): DirectionClip => ({
  facing,
  approved: null,
  pending: {
    state: "inReview",
    jobId: clipJobId(facing),
    resultId: clipResultId(facing),
    plan,
  },
});

const [match] = examples.matches;
const tealMatch = clipMatchSchema.parse({
  ...match,
  pictures: match?.pictures.map((name) => ({ name, now: png, after: png })),
});
/** A match keeps the job of the clip it came from. */
export const savedMatch = {
  jobId: clipJobId("e"),
  resultId: uuid("c1d"),
};

export const walkOf = (
  clips: DirectionClip[],
  change: Partial<ActionClips> = {}
): ActionClips => ({
  action: "Walk",
  request: { preset: "walk", frames: 6, plays: "loop" },
  plan,
  targetSize: { width: 64, height: 64 },
  palette: null,
  groundY: 60,
  clips,
  ...change,
});

export function clipJob(
  facing: Facing,
  slot: GenerationJob["slots"][number],
  action = "Walk"
): GenerationJob {
  return {
    id: clipJobId(facing),
    request: {
      projectId,
      requestId: uuid(`c1f${spot(facing)}`),
      prompt: `Knight, ${facing} walk`,
      candidateCount: 1,
      settings: {
        artType: "pixelArt",
        targetSize: { width: 64, height: 64 },
        grid: "none",
        transparentBackground: true,
      },
      referenceRevisionId: viewRevisionId(facing),
      motion: {
        clip: {
          preset: action === "Walk" ? "walk" : "custom",
          name: action,
          frames: 6,
          plays: "loop",
          view: { characterAssetId, characterName: "Knight", facing, plan },
        },
      },
    },
    slots: [slot],
    verifiedCount: 0,
    succeededCount: 0,
    canCancel: slot.status === "running",
    cancelRequested: false,
    paused: false,
    persistenceFailure: null,
  };
}
export const doneJob = (facing: Facing) =>
  clipJob(facing, slots.done(1, `c1c${spot(facing)}`));

/** The clip as the clip list knows it, by direction or on its own. */
export const listedClip = (
  facing: Facing | undefined,
  name = "Walk",
  number = 1
): ClipAsset => ({
  assetId: facing ? clipAssetId(facing) : uuid(`d1a${number}`),
  name,
  origin: {
    jobId: uuid(`d1b${number}`),
    resultId: uuid(`d1c${number}`),
    referenceRevisionId: facing ? viewRevisionId(facing) : characterRevisionId,
  },
  ...(facing && {
    direction: {
      action: name,
      view: { characterAssetId, characterName: "Knight", facing, plan },
    },
  }),
  separate: false,
  edited: false,
  editUnreadable: false,
  active: {
    revisionId: facing ? clipRevisionId(facing) : uuid(`d1e${number}`),
    number: 1,
    frames: 6,
    lengthMs: 480,
  },
});

const knightResult = {
  resultId: uuid("ab01"),
  sourceId: uuid("5005"),
  imagePath: "assets/knight.png",
  recordPath: "assets/knight.generation.json",
  sha256: "a".repeat(64),
  hasAlpha: true,
  width: 64,
  height: 64,
};
const records: Project["generationRecords"] = [
  {
    resultId: knightResult.resultId,
    sourceId: knightResult.sourceId,
    imagePath: knightResult.imagePath,
    recordPath: knightResult.recordPath,
    assetName: "Knight",
    approvedRevision: {
      assetId: characterAssetId,
      revisionId: characterRevisionId,
      sourceId: knightResult.sourceId,
      sha256: "a".repeat(64),
    },
    activeRevision: true,
    revisionResult: knightResult,
  },
];

export const diagnosis: CodexDiagnosis = {
  diagnosticId: uuid("d1"),
  canSignIn: false,
  capabilityCheckFailed: false,
  status: "chatgptSession",
  executable: "/fixture/codex",
  version: "0.174.0",
  imageGenerationCapability: true,
  imageToolStatus: "verified",
};

/** Answers like the core for one knight with eight approved views. */
export function fakeClips({
  actions = [],
  views = ring,
  jobs = [],
  clips = [],
  frames = {},
  damaged = 0,
}: {
  actions?: ActionClips[];
  /** The approved views. */
  views?: readonly Facing[];
  jobs?: GenerationJob[];
  /** The project's approved clips. */
  clips?: ClipAsset[];
  /** How many frames the clip of a direction plays; six when left out. */
  frames?: Partial<Record<Facing, number>>;
  damaged?: number;
} = {}) {
  const base = fakeViews({
    jobs,
    character: { views: views.map(approvedView) },
  });
  base.state.clips = { characterAssetId, actions, damaged };
  const open = vi.fn<Client["clips"]["open"]>(async ({ target }) => {
    const facing = ring.find((item) =>
      target.kind === "asset"
        ? clipAssetId(item) === target.assetId
        : clipResultId(item) === target.resultId
    );
    const count = (facing && frames[facing]) ?? 6;
    const picture = pictureHash(1);
    const opened = fakeClip({
      size: 64,
      groundY: 60,
      poses: Array.from({ length: count }, () => ({ picture, low: 59 })),
      pictures: { [picture]: png },
      target,
      origin: {
        jobId: uuid("d1b0"),
        resultId: uuid("d1c0"),
        referenceRevisionId: characterRevisionId,
      },
      approved: target.kind === "asset",
    }).open();
    if (facing && opened.document.base.revision) {
      opened.document.base.revision.revisionId = clipRevisionId(facing);
    }
    return await Promise.resolve(opened);
  });
  const start = vi.fn<Client["jobs"]["start"]>(async (request) => {
    const clip = motionClipOptions(request.motion);
    const facing = clip?.view?.facing;
    if (facing === undefined) {
      throw new ORPCError("INVALID_REQUEST");
    }
    const job = clipJob(facing, slots.running(1), clip?.name);
    base.state.jobs = [job, ...base.state.jobs];
    return await Promise.resolve(job);
  });
  const { calls } = base;
  const matches = {
    previewMatch: vi
      .fn<Client["characters"]["previewMatch"]>()
      .mockResolvedValue(tealMatch),
    saveMatch: vi
      .fn<Client["characters"]["saveMatch"]>()
      .mockResolvedValue(savedMatch),
  };
  const client = {
    characters: {
      ...calls,
      ...matches,
      list: async () => await Promise.resolve({ cards: [], damaged: [] }),
      link: vi.fn<Client["characters"]["link"]>(),
      unlink: vi.fn<Client["characters"]["unlink"]>(),
    },
    jobs: { ...base.client.jobs, start },
    clips: {
      list: async () => await Promise.resolve({ clips, damaged: 0 }),
      open,
    },
    assets: {
      approvedRevisionPreview: async () => await Promise.resolve(png),
    },
    library: { preview: async () => await Promise.resolve(png) },
    styles: base.client.styles,
    editing: base.client.editing,
  };
  return {
    state: base.state,
    calls: { ...calls, ...matches, start, open },
    project: { id: projectId, generationRecords: records },
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the calls these screens make are there.
    orpc: createTanstackQueryUtils(client as unknown as Client),
  };
}
