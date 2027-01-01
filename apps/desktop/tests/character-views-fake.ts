import type {
  CharacterView,
  CharacterViews,
  contract,
  Facing,
  GenerationJob,
  ViewPlan,
  ViewRejection,
} from "@gameartcraft/contracts";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { vi } from "vitest";

import type { ViewsCore } from "../src/renderer/features/characters/ui/views/views-data";

type Client = ContractRouterClient<typeof contract>;

export const projectId = "77777777-7777-4777-8777-777777777777";
export const knightId = "a0100000-1111-4111-8111-111111111111";
const png = "data:image/png;base64,AA==";
const ring: readonly Facing[] = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];
const uuid = (prefix: string, facing: Facing) =>
  `${prefix}${ring.indexOf(facing)}00-2222-4222-8222-222222222222`.padStart(
    36,
    "0"
  );

export const plan: ViewPlan = {
  camera: "lowTopDown",
  equipment: [
    { item: "sword", held: "hand", side: "right" },
    { item: "shield", held: "arm", side: "left" },
  ],
};

export const jobIdOf = (facing: Facing) => uuid("00001b0", facing);
export const resultIdOf = (facing: Facing) => uuid("0000c30", facing);

export function approved(facing: Facing): CharacterView {
  return {
    state: "approved",
    facing,
    revision: {
      assetId: uuid("0000a20", facing),
      revisionId: uuid("0000e20", facing),
      sourceId: uuid("0000f20", facing),
      sha256: "a".repeat(64),
    },
    revisionNumber: 1,
  };
}

export function inReview(facing: Facing): CharacterView {
  return {
    state: "inReview",
    facing,
    jobId: jobIdOf(facing),
    resultId: resultIdOf(facing),
  };
}

const swappedSides: ViewRejection = {
  reason: { kind: "equipment", index: 0 },
  note: "The sword and shield swapped sides.",
};

export function rejected(
  facing: Facing,
  rejection: ViewRejection | null = swappedSides
): CharacterView {
  return {
    state: "rejected",
    facing,
    jobId: jobIdOf(facing),
    resultId: resultIdOf(facing),
    plan,
    rejection,
  };
}

export function character(
  views: CharacterView[],
  change: Partial<CharacterViews> = {}
): CharacterViews {
  return {
    characterAssetId: knightId,
    revision: {
      assetId: knightId,
      revisionId: "e0100000-1111-4111-8111-111111111111",
      sourceId: "f0100000-1111-4111-8111-111111111111",
      sha256: "b".repeat(64),
    },
    revisionNumber: 2,
    name: "Knight",
    targetSize: { width: 64, height: 64 },
    palette: { id: "d0100000-1111-4111-8111-111111111111", name: "Ember 16" },
    colors: 16,
    groundRow: 60,
    plan: views.length > 0 ? plan : null,
    views,
    ...change,
  };
}

/** A job for one facing that Codex works on, or that ended without a picture. */
export function viewJob(
  facing: Facing,
  state: "making" | "failed" | "drawn",
  id = uuid("00001f0", facing)
): GenerationJob {
  const running = state === "making";
  return {
    id,
    request: {
      projectId,
      requestId: id,
      prompt: "Knight",
      candidateCount: 1,
      referenceRevisionId: "e0100000-1111-4111-8111-111111111111",
      settings: {
        artType: "pixelArt",
        grid: "none",
        transparentBackground: true,
        targetSize: { width: 64, height: 64 },
      },
      view: {
        characterAssetId: knightId,
        characterName: "Knight",
        facing,
        plan,
      },
    },
    slots: [
      {
        id: uuid("0000510", facing),
        ordinal: 1,
        status: running ? "running" : "failed",
        retryEligible: !running,
        attempts:
          state === "drawn"
            ? [
                {
                  id: uuid("0000520", facing),
                  threadId: null,
                  turnId: null,
                  toolId: null,
                  candidate: {
                    resultId: resultIdOf(facing),
                    sourceId: uuid("0000530", facing),
                    imagePath: "a.png",
                    recordPath: "a.json",
                    sha256: "c".repeat(64),
                    width: 1024,
                    height: 1024,
                    hasAlpha: true,
                  },
                  terminal: "completed",
                  artifactInvalid: false,
                  cleanupReason: null,
                },
              ]
            : [],
      },
    ],
    verifiedCount: 0,
    succeededCount: 0,
    canCancel: running,
    cancelRequested: false,
    paused: false,
    persistenceFailure: null,
  };
}

/** Answers like the core for one character; each call can be replaced. */
export function viewsCore(answer: CharacterViews, jobs: GenerationJob[] = []) {
  const calls = {
    views: vi.fn<Client["characters"]["views"]>(
      async () => await Promise.resolve(answer)
    ),
    viewPreview: vi.fn<Client["characters"]["viewPreview"]>(
      async ({ resultId }) =>
        await Promise.resolve({
          resultId,
          jobId: jobIdOf("n"),
          view: {
            characterAssetId: knightId,
            characterName: "Knight",
            facing: "n" as const,
            plan,
          },
          completed: true,
          sha256: "d".repeat(64),
          artHeight: 54,
          referenceArtHeight: 54,
          checks: {
            size: { width: 64, height: 64 },
            colors: 16,
            recoloredPixels: 0,
            groundRow: 60,
            groundShift: 0,
          },
          png,
        })
    ),
    list: vi.fn<Client["jobs"]["list"]>(
      async () => await Promise.resolve(jobs)
    ),
    preview: vi.fn<Client["jobs"]["preview"]>(
      async () => await Promise.resolve(png)
    ),
    revision: vi.fn<Client["assets"]["approvedRevisionPreview"]>(
      async () => await Promise.resolve(png)
    ),
  };
  const client = {
    characters: { views: calls.views, viewPreview: calls.viewPreview },
    jobs: { list: calls.list, preview: calls.preview },
    assets: { approvedRevisionPreview: calls.revision },
  };
  const core: ViewsCore = createTanstackQueryUtils(client);
  return { core, calls };
}
