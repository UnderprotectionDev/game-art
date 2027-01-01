import type {
  Candidate,
  contract,
  GenerationJob,
  Project,
  TerrainOrigin,
  Tileset,
  TilesetContent,
  TilesetInspection,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { vi } from "vitest";

type Client = ContractRouterClient<typeof contract>;
type Slot = GenerationJob["slots"][number];
type Detail = Extract<TilesetInspection["detail"], { kind: "platform" }>;

export const projectId = "77777777-7777-4777-8777-777777777777";
/** A readable UUID: `uuid("c401")` shows up as "C-C401". */
export const uuid = (head: string) =>
  `${head.padEnd(8, "0")}-0000-4000-8000-000000000000`;
export const project: Project = {
  id: projectId,
  name: "Forest",
  folder: "/projects/forest",
  generationRecords: [],
};
export const hills: TilesetContent = {
  kind: "platform",
  surface: "Moss",
  inside: "Soil",
  set: 23,
};

export const result = (head: string): Candidate => ({
  resultId: uuid(head),
  sourceId: uuid("5005"),
  imagePath: `assets/${head}.png`,
  recordPath: `assets/${head}.json`,
  sha256: "a".repeat(64),
  width: 1024,
  height: 1024,
  hasAlpha: true,
});

const attempt = (fields: Partial<Slot["attempts"][number]>) => ({
  id: uuid("a77e"),
  threadId: null,
  turnId: null,
  toolId: null,
  candidate: null,
  terminal: null,
  artifactInvalid: false,
  cleanupReason: null,
  ...fields,
});
export const slots = {
  done: (
    ordinal: number,
    head: string,
    sourceId = result(head).sourceId
  ): Slot => ({
    id: uuid(`51${ordinal}`),
    ordinal,
    status: "succeeded",
    retryEligible: false,
    attempts: [
      attempt({
        candidate: { ...result(head), sourceId },
        terminal: "completed",
      }),
    ],
  }),
  running: (ordinal: number): Slot => ({
    id: uuid(`51${ordinal}`),
    ordinal,
    status: "running",
    retryEligible: false,
    attempts: [attempt({})],
  }),
  /** Stopped before a request was sent, so there is nothing to send again. */
  stopped: (ordinal: number): Slot => ({
    id: uuid(`51${ordinal}`),
    ordinal,
    status: "cancelled",
    retryEligible: false,
    attempts: [],
  }),
  failed: (ordinal: number): Slot => ({
    id: uuid(`51${ordinal}`),
    ordinal,
    status: "failed",
    retryEligible: true,
    attempts: [attempt({ terminal: "timeout" })],
  }),
};

export function tilesetJob(
  id: string,
  jobSlots: Slot[],
  tileset: Partial<NonNullable<GenerationJob["request"]["tileset"]>> = {}
): GenerationJob {
  const open = jobSlots.some(({ status }) => status === "running");
  const content = tileset.content ?? hills;
  return {
    id: uuid(id),
    request: {
      projectId,
      requestId: uuid(`${id}f`),
      prompt:
        content.kind === "platform"
          ? `Surface: ${content.surface}\nInside: ${content.inside}`
          : content.description,
      candidateCount: jobSlots.length,
      settings: {
        artType: "pixelArt",
        targetSize: { width: 64, height: 64 },
        grid: "none",
        transparentBackground: content.kind === "platform",
      },
      tileset: { name: "Moss", content, ...tileset },
    },
    slots: jobSlots,
    verifiedCount: 0,
    succeededCount: 0,
    canCancel: open,
    cancelRequested: false,
    paused: false,
    persistenceFailure: null,
  };
}

export const complete: Detail = {
  kind: "platform",
  set: 23,
  atlas: { columns: 8, rows: 3 },
  extras: { flatTop: 0, solid: 0 },
  filled: [],
  check: { missing: [], blockedSides: [], joins: { total: 144, breaks: [] } },
};
export const withoutTiles = (
  ...missing: Detail["check"]["missing"]
): Detail => ({
  ...complete,
  check: { missing, blockedSides: [], joins: null },
});

export const savedTileset = (
  id: string,
  fields: Partial<Tileset> = {}
): Tileset => ({
  id: uuid(id),
  name: "Moss",
  content: hills,
  tileSize: 64,
  artType: "pixelArt",
  candidates: [],
  revisions: [],
  activeRevisionId: fields.revisions?.at(-1)?.revision.revisionId,
  ...fields,
});
export const savedCandidate = (
  ordinal: number,
  head: string,
  fields: Partial<Tileset["candidates"][number]> = {}
): Tileset["candidates"][number] => ({
  resultId: uuid(head),
  slotId: uuid(`51${ordinal}`),
  ordinal,
  madeBy: "ai",
  createdAt: "2026-12-28T10:00:00Z",
  ...fields,
});
export const savedRevision = (
  number: number,
  head: string
): Tileset["revisions"][number] => ({
  number,
  name: "Moss",
  candidateResultId: uuid("c401"),
  result: result(head),
  revision: {
    assetId: uuid("a55e"),
    revisionId: uuid(`4e${number}`),
    sourceId: uuid("5005"),
    sha256: "a".repeat(64),
  },
});

/** An approved texture whose result starts with `head`. */
export function savedTexture(
  id: string,
  head: string,
  name: string,
  {
    size = 64,
    repeats = "everySide",
    ...fields
  }: Partial<Tileset> & {
    size?: number;
    repeats?: "everySide" | "sideways";
  } = {}
): Tileset {
  const base = savedRevision(1, head);
  return savedTileset(id, {
    name,
    content: { kind: "texture", description: name, repeats },
    tileSize: size,
    revisions: [
      {
        ...base,
        name,
        result: {
          ...base.result,
          width: size,
          height: size,
          sha256: head.padEnd(64, "0"),
        },
        revision: { ...base.revision, revisionId: uuid(`${head}e`) },
      },
    ],
    ...fields,
  });
}

export const seamless: Extract<
  TilesetInspection["detail"],
  { kind: "texture" }
> = {
  kind: "texture",
  repeats: "everySide",
  terrainEligible: true,
  seams: {
    leftToRight: { source: 64, prepared: 0 },
    topToBottom: { source: 64, prepared: 0 },
  },
};

/** A terrain that was built, and approved when `approved` is set. */
export function savedTerrain(
  head: string,
  name: string,
  {
    approved = false,
    now = { state: "same" },
  }: { approved?: boolean; now?: TerrainOrigin["upper"]["now"] } = {}
): Tileset {
  const revision = savedRevision(1, head);
  const source = {
    revision: revision.revision,
    sha256: "a".repeat(64),
    name: "Grass",
    path: "assets/grass.png",
    now,
  };
  const terrain = { upper: source, lower: source };
  return savedTileset(head, {
    name,
    content: { kind: "terrain" },
    ...(approved
      ? { revisions: [{ ...revision, name, terrain }] }
      : {
          candidates: [savedCandidate(1, head, { madeBy: "terrain", terrain })],
        }),
  });
}

function fail(code: string): never {
  throw new ORPCError(code);
}

/** What the core holds. Tests change it like the core would. */
export function fakeCore({
  jobs = [],
  tilesets = [],
  looks = {},
  coverFaults = {},
  setAside = [],
}: {
  jobs?: GenerationJob[];
  tilesets?: Tileset[];
  /** What each result shows: its checks, or the error it gives. */
  looks?: Record<string, TilesetInspection["detail"] | string>;
  coverFaults?: Record<string, number>;
  setAside?: string[];
}) {
  const state = { jobs, tilesets, looks, setAside };
  const inspect = vi.fn<Client["tilesets"]["inspect"]>(async ({ resultId }) => {
    await Promise.resolve();
    const look = state.looks[resultId.slice(0, 4)] ?? complete;
    if (typeof look === "string") {
      return fail(look);
    }
    return {
      resultId,
      sha256: "b".repeat(64),
      width: 512,
      height: 192,
      tileSize: 64,
      image: "data:image/png;base64,AAAA",
      source: null,
      detail: look,
    };
  });
  const list = vi.fn<Client["tilesets"]["list"]>(
    async () => await Promise.resolve(state.tilesets)
  );
  const calls = {
    sentTilesets: vi.fn<Client["exports"]["sentTilesets"]>(
      async () => await Promise.resolve([])
    ),
    drawTerrain: vi.fn<Client["tilesets"]["drawTerrain"]>(
      async () =>
        await Promise.resolve({
          sha256: "c".repeat(64),
          width: 512,
          height: 256,
          tileSize: 64,
          image: "data:image/png;base64,AAAA",
        })
    ),
    start: vi.fn<Client["jobs"]["start"]>(),
    cancel: vi.fn<Client["jobs"]["cancel"]>(),
    retry: vi.fn<Client["jobs"]["retry"]>(),
    derive: vi.fn<Client["tilesets"]["derive"]>(),
    approve: vi.fn<Client["tilesets"]["approve"]>(),
    record: vi.fn<Client["library"]["record"]>(),
    style: vi.fn<Client["styles"]["getStyleProfile"]>(
      async () => await Promise.resolve(null)
    ),
    usage: vi.fn<Client["jobs"]["usageLimit"]>(
      async () => await Promise.resolve({ state: "available" })
    ),
    preview: vi.fn<Client["jobs"]["preview"]>(
      async () => await Promise.resolve("data:image/png;base64,AAAA")
    ),
    list,
    inspect,
    cover: vi.fn<Client["tilesets"]["cover"]>(async ({ resultId }) => {
      await Promise.resolve();
      const look = state.looks[resultId.slice(0, 4)] ?? complete;
      if (typeof look === "string") {
        return fail(look);
      }
      return {
        tiles:
          look.kind === "platform"
            ? look.set + look.extras.flatTop + look.extras.solid
            : null,
        faultTiles: coverFaults[resultId.slice(0, 4)] ?? 0,
        image: "data:image/png;base64,AA==",
      };
    }),
  };
  const client = {
    jobs: {
      list: async () => await Promise.resolve(state.jobs),
      preview: calls.preview,
      referencePreview: vi.fn<Client["jobs"]["referencePreview"]>(),
      journal: async () =>
        await Promise.resolve({ state: "available", damagedJobIds: [] }),
      usageLimit: calls.usage,
      start: calls.start,
      cancel: calls.cancel,
      retry: calls.retry,
      setJournalAside: vi.fn<Client["jobs"]["setJournalAside"]>(),
      recheckUsageLimit: vi.fn<Client["jobs"]["recheckUsageLimit"]>(),
      continueAfterLimit: vi.fn<Client["jobs"]["continueAfterLimit"]>(),
    },
    tilesets: {
      list,
      inspect,
      cover: calls.cover,
      drawTerrain: calls.drawTerrain,
      derive: calls.derive,
      approve: calls.approve,
    },
    exports: { sentTilesets: calls.sentTilesets },
    styles: {
      getStyleProfile: calls.style,
      listPalettes: async () =>
        await Promise.resolve({ palettes: [], damaged: [] }),
    },
    library: {
      record: calls.record,
      list: vi.fn<Client["library"]["list"]>(),
    },
    editing: {
      previewPixelGrid: vi.fn<Client["editing"]["previewPixelGrid"]>(),
      inspectPixelGrid: vi.fn<Client["editing"]["inspectPixelGrid"]>(),
    },
    projects: {
      current: async () => await Promise.resolve(project),
      open: vi.fn<Client["projects"]["open"]>(),
      create: vi.fn<Client["projects"]["create"]>(),
      close: vi.fn<Client["projects"]["close"]>(),
      inspectFolder: vi.fn<Client["projects"]["inspectFolder"]>(),
    },
  };
  return {
    state,
    calls,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the calls the tab makes are there.
    orpc: createTanstackQueryUtils(client as unknown as Client),
  };
}
