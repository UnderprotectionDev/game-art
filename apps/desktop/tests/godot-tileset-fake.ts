// A small stateful Godot core for the tileset delivery screens and the state
// workbench. It answers like the Rust core; the core's own tests own the exact
// rules.
import type {
  GodotDeliveryInput,
  GodotTarget,
  GodotTilesetContent,
  GodotTilesetDelivery,
  GodotTilesetError,
  GodotTilesetInput,
  GodotTilesetPicture,
  GodotTilesetProblem,
  GodotTilesetView,
  RecordGodotTilesetCheckInput,
  SentTileset,
  StartGodotTilesetInput,
  TerrainOrigin,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";

import { deliveryIds } from "./godot-clip-fake";

type Part = "picture" | "tileSet";
const parts = ["picture", "tileSet"] as const satisfies readonly Part[];
type Edited = Extract<GodotTilesetView["disk"], { kind: "edited" }>;
type OpenFile = Extract<GodotTilesetView["disk"], { kind: "open" }>["picture"];

export const tilesetIds = {
  projectId: "77777777-7777-4777-8777-777777777777",
  assetId: "0a210000-1111-4111-8111-111111111111",
  first: "0a210000-2222-4222-8222-222222222221",
  second: "0a210000-2222-4222-8222-222222222222",
  grass: "0a180000-3333-4333-8333-333333333333",
  dirt: "0a190000-3333-4333-8333-333333333333",
} as const;

const revision = (number: 1 | 2) => ({
  revisionId: number === 1 ? tilesetIds.first : tilesetIds.second,
  number,
});

/** Grass over Dirt. */
export const grassPath = (number: 1 | 2): GodotTilesetContent => ({
  revision: revision(number),
  tileSize: 64,
  atlas: { columns: 8, rows: 4 },
  tiles: 32,
  rules: {
    kind: "corners",
    upper: { name: "Grass", color: "#5a9e4b" },
    lower: { name: "Dirt", color: "#8a5a3a" },
  },
});

const noExtras = { flatTop: 0, solid: 0 };

/** A platform set of 23 tiles. The extra pictures come after tile 47. */
export const forestHills = (
  number: 1 | 2,
  extras = noExtras
): GodotTilesetContent => {
  const more = extras.flatTop + extras.solid;
  return {
    revision: revision(number),
    tileSize: 64,
    atlas: { columns: 12, rows: more === 0 ? 2 : 5 },
    tiles: 23 + more,
    rules: {
      kind: "sides",
      ground: { name: "Forest hills", color: "#5c7f3a" },
      set: 23,
      extras,
    },
  };
};

const sha256 = "a".repeat(64);
const source = (assetId: string, name: string): TerrainOrigin["upper"] => ({
  revision: {
    assetId,
    revisionId: assetId,
    sourceId: assetId,
    sha256,
  },
  sha256,
  name,
  path: `assets/${name.toLowerCase()}.png`,
  now: { state: "same" },
});
export const sameSources: TerrainOrigin = {
  upper: source(tilesetIds.grass, "Grass"),
  lower: source(tilesetIds.dirt, "Dirt"),
};
/** The file of one source is newer than the atlas. */
export const changedSource = (
  sides: readonly ("upper" | "lower")[],
  savedAt: string
): TerrainOrigin => {
  const change = (side: "upper" | "lower") => {
    const { [side]: was } = sameSources;
    return sides.includes(side)
      ? {
          ...was,
          now: {
            state: "changed" as const,
            revision: was.revision,
            sha256: "b".repeat(64),
            savedAt,
          },
        }
      : was;
  };
  return { upper: change("upper"), lower: change("lower") };
};

const samePixels =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

export interface FakeTilesetOptions {
  target?: GodotTarget;
  nearestFilter?: boolean;
  scenes?: GodotTilesetView["scenes"];
  revisions?: readonly GodotTilesetContent[];
  origin?: TerrainOrigin | null;
  problems?: GodotTilesetProblem[];
  /** The picture of a Revision, by its number. */
  image?: (number: number) => string;
  /** The time of the core's next answer. */
  now?: () => Date;
}

export function fakeTilesetGodot({
  target = {
    status: "ready",
    root: "/games/ormanci/game",
    deliveryFolder: "/games/ormanci/game/gameartcraft",
    resFolder: "res://gameartcraft",
    godotVersion: "4.5",
    tested: true,
  },
  nearestFilter = true,
  scenes = { names: [], complete: true },
  revisions = [grassPath(1), grassPath(2)],
  origin = revisions[0]?.rules.kind === "corners" ? sameSources : null,
  problems = [],
  image = () => samePixels,
  now = () => new Date(),
}: FakeTilesetOptions = {}) {
  const terrain = revisions[0]?.rules.kind === "corners";
  const name = terrain ? "Grass Path" : "Forest Hills";
  const stem = terrain ? "grass_path" : "forest_hills";
  let deliveries: GodotTilesetDelivery[] = [];
  let onDisk: string | null = null;
  let edited: Pick<Edited, Part> = { picture: "same", tileSet: "same" };
  let extended = false;
  let found: Partial<Record<Part, OpenFile>> = {};
  let seen = 0;
  const failures = new Map<Part, GodotTilesetError>();
  const refusals = new Map<string, string>();
  const calls: { name: string; input: unknown }[] = [];

  const answer = (call: string, input: unknown) => {
    calls.push({ name: call, input });
    const refusal = refusals.get(call);
    if (refusal !== undefined) {
      throw new ORPCError(refusal);
    }
  };
  const known = (id: string) => {
    const delivery = deliveries.find(({ deliveryId }) => deliveryId === id);
    if (delivery === undefined) {
      throw new ORPCError("DELIVERY_UNAVAILABLE");
    }
    return delivery;
  };
  const put = (delivery: GodotTilesetDelivery) => {
    deliveries = deliveries.map((other) =>
      other.deliveryId === delivery.deliveryId ? delivery : other
    );
    return delivery;
  };
  const contentOf = (id: string) => {
    const content = revisions.find((each) => each.revision.revisionId === id);
    if (content === undefined) {
      throw new ORPCError("TILESET_UNAVAILABLE");
    }
    return content;
  };

  const diskOf = (): GodotTilesetView["disk"] => {
    const open = deliveries.find(({ status }) => status === "open");
    if (open !== undefined) {
      const reads = (part: Part) =>
        found[part] ??
        (open[part].before === "same" || open[part].state === "written"
          ? "after"
          : "before");
      return {
        kind: "open",
        deliveryId: open.deliveryId,
        picture: reads("picture"),
        tileSet: reads("tileSet"),
      };
    }
    if (onDisk === null) {
      return { kind: "new" };
    }
    return parts.some((part) => edited[part] !== "same")
      ? { kind: "edited", deliveryId: onDisk, ...edited }
      : { kind: "delivered", deliveryId: onDisk, extended };
  };

  const beforeOf = (
    part: Part,
    content: GodotTilesetContent
  ): GodotTilesetView[Part]["before"] => {
    if (onDisk === null || edited[part] === "missing") {
      return "nothing";
    }
    if (edited[part] === "edited") {
      return "edited";
    }
    const { tileset: was } = known(onDisk);
    const same =
      part === "picture"
        ? was.revision.revisionId === content.revision.revisionId
        : was.tiles === content.tiles &&
          JSON.stringify(was.rules) === JSON.stringify(content.rules);
    return same ? "same" : "delivered";
  };

  const view = (revisionId: string): GodotTilesetView => {
    const content = contentOf(revisionId);
    const file = (part: Part, end: "png" | "tres") => ({
      name: `${stem}.${end}`,
      resPath: `res://gameartcraft/${stem}.${end}`,
      before: beforeOf(part, content),
    });
    return {
      assetId: tilesetIds.assetId,
      name,
      target: { resFolder: "res://gameartcraft", nearestFilter },
      picture: file("picture", "png"),
      tileSet: file("tileSet", "tres"),
      seen: `seen-${seen}`,
      tileset: content,
      origin,
      problems,
      disk: diskOf(),
      deliveries,
      scenes,
    };
  };

  const start = ({
    revisionId,
    replaces,
    seen: looked,
  }: StartGodotTilesetInput) => {
    const current = view(revisionId);
    const { disk, tileset, picture, tileSet } = current;
    const last = disk.kind === "new" ? null : disk.deliveryId;
    if (disk.kind === "open" || last !== replaces || current.seen !== looked) {
      throw new ORPCError("DELIVERY_CHANGED");
    }
    const at = now().toISOString();
    const delivery: GodotTilesetDelivery = {
      deliveryId: deliveryIds[deliveries.length] ?? deliveryIds[0],
      status: "open",
      startedAt: at,
      updatedAt: at,
      tileset,
      replaces,
      resFolder: "res://gameartcraft",
      picture: { ...picture, state: "waiting" },
      tileSet: { ...tileSet, state: "waiting" },
      failure: null,
      check: null,
    };
    deliveries = [delivery, ...deliveries];
    found = {};
    return delivery;
  };

  const advance = (deliveryId: string) => {
    const delivery = known(deliveryId);
    const part = parts.find((each) => delivery[each].state === "waiting");
    if (delivery.status !== "open" || part === undefined) {
      throw new ORPCError("DELIVERY_CHANGED");
    }
    const updatedAt = now().toISOString();
    const failure = failures.get(part) ?? null;
    if (failure !== null) {
      return put({ ...delivery, updatedAt, failure });
    }
    seen += 1;
    const last = part === "tileSet";
    if (last) {
      onDisk = deliveryId;
      edited = { picture: "same", tileSet: "same" };
    }
    return put({
      ...delivery,
      updatedAt,
      failure,
      [part]: { ...delivery[part], state: "written" },
      status: last ? "delivered" : "open",
    });
  };

  const giveBack = (deliveryId: string) => {
    const delivery = known(deliveryId);
    if (delivery.status !== "open") {
      throw new ORPCError("DELIVERY_CHANGED");
    }
    onDisk = delivery.replaces;
    const back = (part: Part) => ({
      ...delivery[part],
      state:
        delivery[part].before !== "same" && delivery[part].state === "written"
          ? ("restored" as const)
          : ("untouched" as const),
    });
    return put({
      ...delivery,
      status: "returned",
      updatedAt: now().toISOString(),
      failure: null,
      picture: back("picture"),
      tileSet: back("tileSet"),
    });
  };

  const check = (
    deliveryId: string,
    results: RecordGodotTilesetCheckInput["results"]
  ) =>
    put({
      ...known(deliveryId),
      check: {
        recordedAt: now().toISOString(),
        godotVersion: target.status === "ready" ? target.godotVersion : null,
        results,
      },
    });

  return {
    calls,
    deliveries: () => deliveries,
    /** Delivers a Revision as an earlier visit would have. `files` stops it
     * after that many. */
    deliver: (content: GodotTilesetContent, files = 2) => {
      const { revisionId } = content.revision;
      const { deliveryId } = start({
        projectId: tilesetIds.projectId,
        assetId: tilesetIds.assetId,
        revisionId,
        replaces: onDisk,
        seen: view(revisionId).seen,
      });
      for (let step = 0; step < files; step += 1) {
        advance(deliveryId);
      }
      return deliveryId;
    },
    giveBack,
    check,
    /** Changes the files the way Godot or a person would. */
    edit: (change: Partial<typeof edited>) => {
      seen += 1;
      edited = { ...edited, ...change };
    },
    /** The user adds something of their own to the TileSet. */
    extend: () => {
      seen += 1;
      extended = true;
    },
    /** What the core finds at the paths of the open delivery. */
    find: (files: typeof found) => {
      found = files;
    },
    failWrite: (part: Part, failure?: GodotTilesetError) => {
      if (failure === undefined) {
        failures.delete(part);
      } else {
        failures.set(part, failure);
      }
    },
    /** Makes the core turn a call down, or answer again. */
    refuse: (call: string, error?: string) => {
      if (error === undefined) {
        refusals.delete(call);
      } else {
        refusals.set(call, error);
      }
    },
    handlers: {
      godotTarget: () => target,
      godotTileset: (input: GodotTilesetInput) => {
        answer("godotTileset", input);
        return view(input.revisionId);
      },
      godotTilesetPicture: (input: GodotTilesetInput): GodotTilesetPicture => {
        answer("godotTilesetPicture", input);
        const { atlas, tileSize, revision: of } = contentOf(input.revisionId);
        return {
          sha256,
          width: atlas.columns * tileSize,
          height: atlas.rows * tileSize,
          image: image(of.number),
        };
      },
      startGodotTileset: (input: StartGodotTilesetInput) => {
        answer("startGodotTileset", input);
        return start(input);
      },
      advanceGodotTileset: (input: GodotDeliveryInput) => {
        answer("advanceGodotTileset", input);
        return advance(input.deliveryId);
      },
      returnGodotTileset: (input: GodotDeliveryInput) => {
        answer("returnGodotTileset", input);
        return giveBack(input.deliveryId);
      },
      recordGodotTilesetCheck: (input: RecordGodotTilesetCheckInput) => {
        answer("recordGodotTilesetCheck", input);
        return check(input.deliveryId, input.results);
      },
      sentTilesets: (): SentTileset[] =>
        deliveries
          .filter(({ deliveryId }) => deliveryId === onDisk)
          .map(({ deliveryId, tileset, tileSet, updatedAt }) => ({
            assetId: tilesetIds.assetId,
            deliveryId,
            revision: tileset.revision,
            resPath: tileSet.resPath,
            deliveredAt: updatedAt,
          })),
    },
  };
}
export type FakeTilesetGodot = ReturnType<typeof fakeTilesetGodot>;
