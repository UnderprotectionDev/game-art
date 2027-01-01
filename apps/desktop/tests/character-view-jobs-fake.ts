import type {
  CharacterClips,
  CharacterView,
  CharacterViews,
  contract,
  Facing,
  GenerationJob,
  Palette,
  Project,
  UsageLimit,
  ViewPlan,
  ViewPreview,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { vi } from "vitest";

import { projectId, slots, uuid } from "./tileset-core";

export type Client = ContractRouterClient<typeof contract>;
type Slot = GenerationJob["slots"][number];

export const characterAssetId = uuid("a001");
export const characterRevisionId = uuid("ee01");
const image = (name: string) => `data:image/png;base64,${name}`;

export const plan: ViewPlan = {
  camera: "lowTopDown",
  equipment: [
    { item: "sword", held: "hand", side: "right" },
    { item: "shield", held: "arm", side: "left" },
  ],
};

const revision = (assetId: string, revisionId: string) => ({
  assetId,
  revisionId,
  sourceId: uuid("5005"),
  sha256: "a".repeat(64),
});

const revisionOf: Record<Facing, string> = {
  n: "ee10",
  ne: "ee11",
  e: "ee12",
  se: "ee13",
  s: "ee14",
  sw: "ee15",
  w: "ee16",
  nw: "ee17",
};
export const approvedView = (facing: Facing): CharacterView => ({
  state: "approved",
  facing,
  revision: revision(
    uuid(revisionOf[facing].replace("ee", "a1")),
    uuid(revisionOf[facing])
  ),
  revisionNumber: 1,
});
export const inReview = (
  facing: Facing,
  job: string,
  head: string
): CharacterView => ({
  state: "inReview",
  facing,
  jobId: uuid(job),
  resultId: uuid(head),
});

export const knight: CharacterViews = {
  characterAssetId,
  revision: revision(characterAssetId, characterRevisionId),
  revisionNumber: 2,
  name: "Knight",
  targetSize: { width: 64, height: 64 },
  palette: null,
  colors: 16,
  groundRow: 57,
  plan,
  views: [],
};

export function viewJob(
  id: string,
  facing: Facing,
  slot: Slot,
  requestId = uuid(`${id}f`)
): GenerationJob {
  return {
    id: uuid(id),
    request: {
      projectId,
      requestId,
      prompt: `Knight, ${facing} view`,
      candidateCount: 1,
      settings: {
        artType: "pixelArt",
        targetSize: { width: 64, height: 64 },
        grid: "none",
        transparentBackground: true,
      },
      referenceRevisionId: characterRevisionId,
      view: { characterAssetId, characterName: "Knight", facing, plan },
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

const [doneAttempt] = slots.done(1, "c100").attempts;
/** A picture whose turn did not end the way it should. */
export const unfinished = (
  head: string,
  terminal: "interrupted" | null
): Slot => ({
  ...slots.done(1, head),
  status:
    terminal === null ? "candidateAwaitingTurn" : "candidateTurnIncomplete",
  attempts: slots
    .done(1, head)
    .attempts.map((attempt) => ({ ...doneAttempt, ...attempt, terminal })),
});

export function fail(code: string): never {
  throw new ORPCError(code);
}

const later = async <T>(value: T) => await Promise.resolve(value);

export function fakeViews({
  jobs = [],
  character = {},
  usage = { state: "available" },
  palettes = [],
}: {
  jobs?: GenerationJob[];
  character?: Partial<CharacterViews>;
  usage?: UsageLimit;
  palettes?: Palette[];
}) {
  const state = {
    jobs,
    views: { ...knight, ...character },
    clips: { characterAssetId, actions: [], damaged: 0 } as CharacterClips,
    preview: {} as Partial<ViewPreview>,
    records: [] as Project["generationRecords"],
  };
  const calls = {
    views: vi.fn<Client["characters"]["views"]>(
      async () => await later(state.views)
    ),
    clips: vi.fn<Client["characters"]["clips"]>(
      async () => await later(state.clips)
    ),
    viewPreview: vi.fn<Client["characters"]["viewPreview"]>(
      async ({ resultId }) => {
        const job =
          state.jobs.find(({ slots: [slot] }) =>
            slot?.attempts.some(
              ({ candidate }) => candidate?.resultId === resultId
            )
          ) ?? fail("ARTIFACT_UNAVAILABLE");
        return await later({
          resultId,
          jobId: job.id,
          view: job.request.view ?? fail("ARTIFACT_UNAVAILABLE"),
          completed: true,
          sha256: "b".repeat(64),
          artHeight: 47,
          referenceArtHeight: 54,
          checks: {
            size: { width: 64, height: 64 },
            colors: 12,
            recoloredPixels: 34,
            groundRow: 57,
            groundShift: 2,
          },
          png: image(`prepared${resultId.slice(0, 4)}`),
          ...state.preview,
        });
      }
    ),
    approveView: vi.fn<Client["characters"]["approveView"]>(),
    rejectView: vi.fn<Client["characters"]["rejectView"]>(
      async ({ rejection }) => await later(rejection)
    ),
    start: vi.fn<Client["jobs"]["start"]>(
      // oxlint-disable-next-line require-await -- The fake answers at once.
      async (request) => {
        const facing = request.view?.facing ?? fail("INVALID_REQUEST");
        const job = viewJob(
          `f${state.jobs.length}`,
          facing,
          slots.running(1),
          request.requestId
        );
        state.jobs = [job, ...state.jobs];
        return job;
      }
    ),
    retry: vi.fn<Client["jobs"]["retry"]>(),
    referencePreview: vi.fn<Client["jobs"]["referencePreview"]>(
      async ({ revisionId }) => await later(image(revisionId.slice(0, 4)))
    ),
  };
  const client = {
    characters: calls,
    jobs: {
      list: async () => await later(state.jobs),
      start: calls.start,
      retry: calls.retry,
      referencePreview: calls.referencePreview,
      cancel: vi.fn<Client["jobs"]["cancel"]>(),
      continueAfterLimit: vi.fn<Client["jobs"]["continueAfterLimit"]>(),
      preview: async () => await later(image("raw0")),
      setJournalAside: vi.fn<Client["jobs"]["setJournalAside"]>(),
      recheckUsageLimit: vi.fn<Client["jobs"]["recheckUsageLimit"]>(),
      journal: async () =>
        await later({ state: "available", damagedJobIds: [] }),
      usageLimit: async () => await later(usage),
    },
    styles: {
      getStyleProfile: async () => await later(null),
      listPalettes: async () => await later({ palettes, damaged: [] }),
    },
    editing: {
      previewPixelGrid: vi.fn<Client["editing"]["previewPixelGrid"]>(),
      inspectPixelGrid: vi.fn<Client["editing"]["inspectPixelGrid"]>(),
    },
  };
  return {
    state,
    calls,
    client,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the calls these screens make are there.
    orpc: createTanstackQueryUtils(client as unknown as Client),
  };
}
