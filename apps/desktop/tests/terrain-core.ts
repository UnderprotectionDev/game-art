import type {
  contract,
  TerrainOrigin,
  TerrainPicture,
  TerrainSource,
  TilesetInspection,
} from "@gameartcraft/contracts";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { vi } from "vitest";

import type {
  TerrainEntry,
  TerrainPlan,
  TerrainTexture,
} from "../src/renderer/features/tilesets/ui/terrain/terrain-models";
import { project, result, uuid } from "./tileset-core";

type Client = ContractRouterClient<typeof contract>;
type Detail = Extract<TilesetInspection["detail"], { kind: "terrain" }>;

const png = "data:image/png;base64,AAAA";
const texture = (name: string, head: string): TerrainTexture => ({
  name,
  path: `assets/${name.toLowerCase()}.png`,
  tileSize: 64,
  artType: "pixelArt",
  sha256: "c".repeat(64),
  revision: {
    assetId: uuid(head),
    revisionId: uuid(`${head}1`),
    sourceId: uuid("5005"),
    sha256: "c".repeat(64),
  },
});
export const plan: TerrainPlan = {
  name: "Grass on dirt",
  upper: texture("Grass", "a1"),
  lower: texture("Dirt", "a2"),
};

const sourceOf = (
  { name, path, revision, sha256 }: TerrainTexture,
  now?: TerrainSource["now"]
): TerrainSource => ({
  name,
  path,
  revision,
  sha256,
  now: now ?? { state: "same" },
});
export const origin = (now?: TerrainSource["now"]): TerrainOrigin => ({
  upper: sourceOf(plan.upper, now),
  lower: sourceOf(plan.lower),
});
export const changedNow = {
  state: "changed",
  revision: { ...plan.upper.revision, revisionId: uuid("a12") },
  sha256: "d".repeat(64),
  savedAt: "2026-12-28T10:00:00Z",
} as const satisfies TerrainSource["now"];

/** Tile 29 ends too low on its right, so its 8 neighbours don't meet it. */
export const oneBreak: Detail["joins"] = {
  sideBySide: {
    total: 256,
    breaks: [9, 10, 13, 14, 25, 26, 29, 30].map((second) => ({
      first: 29,
      second,
      pixels: 27,
    })),
  },
  stacked: { total: 256, breaks: [] },
};
export const oneFault: Detail["faults"] = [{ tile: 29, side: "right" }];
export const whole: Detail["joins"] = {
  sideBySide: { total: 256, breaks: [] },
  stacked: { total: 256, breaks: [] },
};

export const newAtlas = (
  head = "c1",
  fields: Partial<NonNullable<TerrainEntry["head"]>> = {}
): TerrainEntry => ({
  id: uuid("7e44"),
  name: "Grass on dirt",
  tileSize: 64,
  artType: "pixelArt",
  head: {
    resultId: uuid(head),
    slotId: uuid("7e44"),
    ordinal: 1,
    madeBy: "terrain",
    createdAt: "2026-12-28T10:00:00Z",
    terrain: origin(),
    ...fields,
  },
});
export const approvedAtlas = (now?: TerrainSource["now"]): TerrainEntry => ({
  ...newAtlas(),
  head: undefined,
  revision: {
    number: 1,
    name: "Grass on dirt",
    candidateResultId: uuid("c1"),
    result: result("c9"),
    revision: plan.lower.revision,
    terrain: origin(now),
  },
});

/** What the core answers for terrains. Tests change it like the core would. */
export function terrainCore(
  looks: Record<
    string,
    Partial<Pick<Detail, "faults" | "joins" | "matched">>
  > = {}
) {
  const picture: TerrainPicture = {
    sha256: "e".repeat(64),
    width: 64,
    height: 64,
    tileSize: 64,
    image: png,
  };
  const calls = {
    drawTerrain: vi.fn<Client["tilesets"]["drawTerrain"]>(
      async () => await Promise.resolve(picture)
    ),
    buildTerrain: vi.fn<Client["tilesets"]["buildTerrain"]>(
      async () => await Promise.resolve(result("c1"))
    ),
    inspect: vi.fn<Client["tilesets"]["inspect"]>(
      async ({ resultId }) =>
        await Promise.resolve({
          resultId,
          sha256: "b".repeat(64),
          width: 512,
          height: 256,
          tileSize: 64,
          image: png,
          source: null,
          detail: {
            kind: "terrain",
            atlas: { columns: 8, rows: 4 },
            joins: whole,
            faults: [],
            matched: null,
            ...looks[resultId.slice(0, 2)],
          },
        })
    ),
    derive: vi.fn<Client["tilesets"]["derive"]>(
      async () => await Promise.resolve(result("c2"))
    ),
    list: vi.fn<Client["tilesets"]["list"]>(
      async () => await Promise.resolve([])
    ),
    terrainSource: vi.fn<Client["tilesets"]["terrainSource"]>(
      async () => await Promise.resolve(picture)
    ),
    approve: vi.fn<Client["tilesets"]["approve"]>(),
    record: vi.fn<Client["library"]["record"]>(),
    sentTilesets: vi.fn<Client["exports"]["sentTilesets"]>(
      async () => await Promise.resolve([])
    ),
  };
  const client = {
    tilesets: {
      ...calls,
    },
    exports: { sentTilesets: calls.sentTilesets },
    library: { record: calls.record, list: vi.fn<() => void>() },
    projects: { current: async () => await Promise.resolve(project) },
  };
  return {
    calls,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the calls the terrain screens make are there.
    orpc: createTanstackQueryUtils(client as unknown as Client),
  };
}
