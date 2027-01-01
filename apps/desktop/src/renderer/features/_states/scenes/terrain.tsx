// Throwaway state workbench: the terrain screens inside the real project
// shell, on a fake core. The first group holds the approved Paper screens; the
// parity audit (.claude/skills/verify-gameartcraft/audits/tilesets-parity)
// compares them.
import type {
  SentTileset,
  TerrainOrigin,
  TerrainPicture,
  TilesetInspection,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { ProjectCreation } from "../../projects/ui/project-creation";
import { BuildingTerrain } from "../../tilesets/ui/terrain/building-terrain";
import { OpenedTerrain } from "../../tilesets/ui/terrain/opened-terrain";
import type {
  TerrainEntry,
  TerrainPlan,
  TerrainTexture,
} from "../../tilesets/ui/terrain/terrain-models";
import { candidate, id, project } from "../fixtures";
import brokenAtlas from "../images/tilesets/terrain-broken.png?inline";
import rebuiltAtlas from "../images/tilesets/terrain-grass-dirt-rebuilt.png?inline";
import grassAtlas from "../images/tilesets/terrain-grass-dirt.png?inline";
import snowAtlas from "../images/tilesets/terrain-snow-stone.png?inline";
import { fail, mockCore, pending } from "../mock-core";
import type { Handlers } from "../mock-core";
import { click, find, staticAction } from "../play";
import type { Scene, StateDef } from "../workbench";

const tileSize = 64;
const columns = 8;
const sha256 = "b".repeat(64);
type Detail = Extract<TilesetInspection["detail"], { kind: "terrain" }>;
type Breaks = Detail["joins"]["stacked"]["breaks"];

const wholeJoins = (breaks: Breaks): Detail["joins"] => ({
  sideBySide: { total: 256, breaks },
  stacked: { total: 256, breaks: [] },
});
/** Tile 29 of the Paper atlas ends one line too low on its right. */
const paperBreaks: Breaks = [9, 10, 13, 14, 25, 26, 29, 30].map((second) => ({
  first: 29,
  second,
  pixels: 27,
}));

interface Art {
  image: string;
  breaks?: Breaks;
  matched?: Detail["matched"];
}
const broken: Art = { image: brokenAtlas, breaks: paperBreaks };
const matched: Art = {
  image: grassAtlas,
  matched: { tile: 29, side: "right", pixels: 212 },
};

const inspection = (resultId: string, art: Art): TilesetInspection => ({
  resultId,
  sha256,
  width: columns * tileSize,
  height: 4 * tileSize,
  tileSize,
  image: art.image,
  source: null,
  detail: {
    kind: "terrain",
    atlas: { columns, rows: 4 },
    joins: wholeJoins(art.breaks ?? []),
    faults: art.breaks === undefined ? [] : [{ tile: 29, side: "right" }],
    matched: art.matched ?? null,
  },
});

/** One tile cut out of an atlas, as the core draws it. */
export async function drawnTile(
  src: string,
  tile: number
): Promise<TerrainPicture> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = tileSize;
  canvas.height = tileSize;
  const cell = tile - 1;
  canvas
    .getContext("2d")
    ?.drawImage(
      image,
      -(cell % columns) * tileSize,
      -Math.floor(cell / columns) * tileSize
    );
  return {
    sha256,
    width: tileSize,
    height: tileSize,
    tileSize,
    image: canvas.toDataURL("image/png"),
  };
}

const texture = (name: string): TerrainTexture => ({
  name,
  path: `assets/tilesets/${name.toLowerCase()}/${name.toLowerCase()}-r1.png`,
  tileSize,
  artType: "pixelArt",
  sha256: "a".repeat(64),
  revision: {
    assetId: id("a"),
    revisionId: id("v"),
    sourceId: id("s"),
    sha256: "a".repeat(64),
  },
});
const grass = texture("Grass");
const dirt = texture("Dirt");

const sourceOf = ({
  name,
  path,
  revision,
  sha256: saved,
}: TerrainTexture): TerrainOrigin["upper"] => ({
  name,
  path,
  revision,
  sha256: saved,
  now: { state: "same" },
});
const originOf = (upper: TerrainTexture, lower: TerrainTexture) => ({
  upper: sourceOf(upper),
  lower: sourceOf(lower),
});

function newTerrain(name: string, terrain: TerrainOrigin): TerrainEntry {
  const resultId = id("c");
  return {
    id: resultId,
    name,
    tileSize,
    artType: "pixelArt",
    head: {
      resultId,
      slotId: resultId,
      ordinal: 1,
      madeBy: "terrain",
      terrain,
      createdAt: "2026-12-28T10:00:00Z",
    },
  };
}

function approvedTerrain(name: string, terrain: TerrainOrigin): TerrainEntry {
  const { head, ...entry } = newTerrain(name, terrain);
  const result = candidate();
  return {
    ...entry,
    revision: {
      number: 1,
      name,
      candidateResultId: head?.resultId ?? result.resultId,
      result,
      revision: grass.revision,
      terrain,
    },
  };
}

/** The Tilesets tab with a surface in it. */
export function TilesetsShell({
  core,
  children,
}: {
  core: CoreQueryUtils;
  children: ReactNode;
}) {
  return (
    <main className="app-root">
      <ProjectCreation
        projects={core.projects}
        jobs={core.jobs}
        chooseFolder={async () => await pending()}
        codexStatus={{ label: "Connected", tone: "success" }}
        version={{ appVersion: "0.2.0", coreVersion: "0.2.0" }}
        renderConnection={() => null}
        renderWorkspace={(_project, view) => (
          <div hidden={view !== "tilesets"} className="tilesets-surface">
            {children}
          </div>
        )}
      />
    </main>
  );
}

function Shell({
  stateId,
  handlers,
  children,
}: {
  stateId: string;
  handlers: Handlers;
  children: (core: CoreQueryUtils) => ReactNode;
}) {
  const core = useMemo(
    () =>
      mockCore(
        {
          "projects.current": () => project,
          "jobs.list": () => [],
          "library.list": () => [],
          "exports.sentTilesets": () => [],
          ...handlers,
        },
        stateId
      ),
    [stateId, handlers]
  );
  return (
    <TilesetsShell core={core}>
      <div className="tilesets-workspace">
        <div className="tilesets-area">{children(core)}</div>
      </div>
    </TilesetsShell>
  );
}

const plan: TerrainPlan = { name: "Grass on dirt", upper: grass, lower: dirt };

/** Stops after some tiles, so the screen holds still. */
function Building({
  stateId,
  drawn = 32,
  then = pending,
}: {
  stateId: string;
  drawn?: number;
  then?: () => unknown;
}) {
  const handlers = useMemo(
    () => ({
      "tilesets.drawTerrain": async ({ tiles }: { tiles: number[] }) => {
        const [tile] = tiles;
        return tile > drawn && tile !== 16
          ? await then()
          : await drawnTile(grassAtlas, tile);
      },
      "tilesets.buildTerrain": then,
    }),
    [drawn, then]
  );
  return (
    <Shell stateId={stateId} handlers={handlers}>
      {(core) => (
        <BuildingTerrain
          orpc={core}
          projectId={project.id}
          plan={plan}
          onStop={staticAction}
          onBuilt={staticAction}
        />
      )}
    </Shell>
  );
}

/** A saved terrain whose matched edge becomes the newest result. */
function Opened({
  stateId,
  first,
  art,
}: {
  stateId: string;
  first: TerrainEntry;
  art: Art | "ARTIFACT_UNAVAILABLE";
}) {
  const [entry, setEntry] = useState(first);
  const handlers = useMemo(() => {
    const matchedId = id("c");
    const src = typeof art === "string" ? grassAtlas : art.image;
    return {
      "tilesets.inspect": ({ resultId }: { resultId: string }) => {
        if (resultId === matchedId) {
          return inspection(resultId, matched);
        }
        return typeof art === "string"
          ? fail(art)()
          : inspection(resultId, art);
      },
      "tilesets.terrainSource": async ({ source }: { source: string }) =>
        await drawnTile(src, source === "upper" ? 16 : 1),
      "tilesets.derive": () => {
        const { head } = first;
        if (head !== undefined) {
          setEntry({
            ...first,
            head: {
              ...head,
              resultId: matchedId,
              madeBy: "matchEdge",
              inputResultId: head.resultId,
            },
          });
        }
        return { ...candidate(), resultId: matchedId };
      },
    };
  }, [first, art]);
  return (
    <Shell stateId={stateId} handlers={handlers}>
      {(core) => (
        <OpenedTerrain
          orpc={core}
          projectId={project.id}
          entry={entry}
          terrains={[entry]}
          active
          changeSetAside={() => {
            setEntry(first);
          }}
          onClose={staticAction}
          onEdit={staticAction}
          onSend={staticAction}
        />
      )}
    </Shell>
  );
}

const grassDirt = newTerrain("Grass on dirt", originOf(grass, dirt));
const snowStone = newTerrain(
  "Stone Snow",
  originOf(texture("Snow"), texture("Stone"))
);
const approvedGrass = approvedTerrain("Grass on dirt", originOf(grass, dirt));

/** Grass was saved again at 14:02 today; the approved atlas holds the old one. */
const savedAt = new Date(new Date().setHours(14, 2, 0, 0)).toISOString();
const newGrass = { ...grass, sha256: "c".repeat(64) };
const changedGrass: TerrainOrigin["upper"] = {
  ...sourceOf(grass),
  now: {
    state: "changed",
    revision: newGrass.revision,
    sha256: newGrass.sha256,
    savedAt,
  },
};
const missingGrass: TerrainOrigin["upper"] = {
  ...sourceOf(grass),
  now: { state: "unusable", reason: "missing" },
};
const staleEntry = (upper: TerrainOrigin["upper"], lower = sourceOf(dirt)) =>
  approvedTerrain("Grass on dirt", { upper, lower });
const staleGrass = staleEntry(changedGrass);
const approvedSnow = approvedTerrain(
  "Stone Snow",
  originOf(texture("Stone"), texture("Snow"))
);

/** The game got the approved atlas before Grass changed. */
const sentGrass: SentTileset = {
  assetId: grass.revision.assetId,
  deliveryId: id("d"),
  revision: { revisionId: grass.revision.revisionId, number: 1 },
  resPath: "res://gameartcraft/grass_on_dirt.tres",
  deliveredAt: "2026-12-28T11:00:00Z",
};

const diskFull = () => {
  throw new ORPCError("STORAGE_FULL", {
    data: { neededBytes: 1_900_000, freeBytes: 400_000 },
  });
};

/** An approved atlas with a changed texture. A rebuild draws `drawn` tiles
 * and then does what `then` does; without it the new atlas is saved. */
function Stale({
  stateId,
  first = staleGrass,
  drawn = 32,
  then,
}: {
  stateId: string;
  first?: TerrainEntry;
  drawn?: number;
  then?: () => unknown;
}) {
  const [entry, setEntry] = useState(first);
  const handlers = useMemo(() => {
    const rebuiltId = id("c");
    return {
      "exports.sentTilesets": () => [sentGrass],
      "tilesets.inspect": ({ resultId }: { resultId: string }) => {
        if (resultId === rebuiltId) {
          return inspection(resultId, { image: rebuiltAtlas });
        }
        return inspection(resultId, {
          image:
            resultId === approvedSnow.revision?.result.resultId
              ? snowAtlas
              : grassAtlas,
        });
      },
      "tilesets.terrainSource": async ({
        resultId,
        source,
        version,
      }: {
        resultId: string;
        source: "upper" | "lower";
        version: string;
      }) => {
        const { now } = first.revision?.terrain[source] ?? {};
        if (version === "now" && now?.state === "unusable") {
          return fail("SOURCE_UNAVAILABLE")();
        }
        return await drawnTile(
          version === "now" || resultId === rebuiltId
            ? rebuiltAtlas
            : grassAtlas,
          source === "upper" ? 16 : 1
        );
      },
      "tilesets.drawTerrain": async ({ tiles: [tile] }: { tiles: number[] }) =>
        tile > drawn && then !== undefined
          ? await then()
          : await drawnTile(rebuiltAtlas, tile),
      "tilesets.derive": async () => {
        await then?.();
        const lower = first.revision?.terrain.lower ?? sourceOf(dirt);
        setEntry({
          ...first,
          head: {
            resultId: rebuiltId,
            slotId: first.id,
            ordinal: 1,
            madeBy: "rebuild",
            inputResultId: first.revision?.result.resultId,
            terrain: { upper: sourceOf(newGrass), lower },
            createdAt: savedAt,
          },
        });
        return { ...candidate(), resultId: rebuiltId };
      },
    };
  }, [first, drawn, then]);
  return (
    <Shell stateId={stateId} handlers={handlers}>
      {(core) => (
        <OpenedTerrain
          orpc={core}
          projectId={project.id}
          entry={entry}
          terrains={[entry, approvedSnow]}
          active
          changeSetAside={() => {
            setEntry(first);
          }}
          onClose={staticAction}
          onEdit={staticAction}
          onSend={staticAction}
        />
      )}
    </Shell>
  );
}

const rebuild = async (root: HTMLElement) => {
  await click(root, "button", "Rebuild atlas");
};
const toNextPlace = async (root: HTMLElement) => {
  await click(root, "button", "Next place");
};
const state = (
  group: string,
  stateId: string,
  label: string,
  screen: ReactElement,
  play?: (root: HTMLElement) => Promise<void>
): StateDef => ({
  id: stateId,
  label,
  group,
  render: () => screen,
  play: async (root) => {
    await click(root, '[role="tab"]', /^Tilesets/u);
    await play?.(root);
  },
});
const opened = (
  group: string,
  stateId: string,
  label: string,
  [first, art]: [TerrainEntry, Art | "ARTIFACT_UNAVAILABLE"],
  play?: (root: HTMLElement) => Promise<void>
): StateDef =>
  state(
    group,
    stateId,
    label,
    <Opened stateId={stateId} first={first} art={art} />,
    play
  );

const paper = "Paper screens";
const more = "Other states";
export const terrainScene: Scene = {
  id: "terrain",
  title: "Terrain",
  width: 1440,
  height: 900,
  states: [
    state(
      paper,
      "building",
      "Building 32 tiles",
      <Building stateId="building" drawn={20} />,
      async (root) => {
        await find(root, "strong", "Building tile 21 of 32");
      }
    ),
    opened(paper, "one-break", "1 break", [grassDirt, broken], toNextPlace),
    opened(
      paper,
      "all-joins",
      "All joins",
      [grassDirt, broken],
      async (root) => {
        await click(root, "button", "All joins");
        await toNextPlace(root);
        await toNextPlace(root);
      }
    ),
    opened(
      paper,
      "edge-matched",
      "Edge matched",
      [grassDirt, broken],
      async (root) => {
        await toNextPlace(root);
        await click(root, "button", "Match this edge");
        await find(root, "button", "Undo");
      }
    ),
    opened(paper, "ready", "Ready", [snowStone, { image: snowAtlas }]),
    state(paper, "out-of-date", "Out of date", <Stale stateId="out-of-date" />),
    state(
      paper,
      "rebuilding",
      "Rebuilding",
      <Stale stateId="rebuilding" drawn={12} then={pending} />,
      async (root) => {
        await rebuild(root);
        await find(root, "strong", "Rebuilding tile 13 of 32");
      }
    ),
    state(
      paper,
      "rebuild-failed",
      "Rebuild failed",
      <Stale stateId="rebuild-failed" then={diskFull} />,
      async (root) => {
        await rebuild(root);
        await find(root, "h3", "Rebuild stopped", 8000);
      }
    ),
    state(
      paper,
      "rebuilt",
      "Rebuilt, needs a look",
      <Stale stateId="rebuilt" />,
      async (root) => {
        await rebuild(root);
        await find(root, "button", "Discard new atlas", 8000);
      }
    ),

    opened(
      more,
      "island",
      "Island",
      [grassDirt, { image: grassAtlas }],
      async (root) => {
        await click(root, "button", "Island");
      }
    ),
    opened(more, "approved", "Approved, up to date", [
      approvedGrass,
      { image: grassAtlas },
    ]),
    opened(more, "unreadable", "Unreadable atlas", [
      grassDirt,
      "ARTIFACT_UNAVAILABLE",
    ]),
    state(
      more,
      "both-changed",
      "Both textures changed",
      <Stale
        stateId="both-changed"
        first={staleEntry(changedGrass, {
          ...changedGrass,
          name: "Dirt",
          path: dirt.path,
        })}
      />
    ),
    state(
      more,
      "source-missing",
      "Texture is not there",
      <Stale stateId="source-missing" first={staleEntry(missingGrass)} />
    ),
    state(
      more,
      "rebuild-source-changed",
      "Texture changed during a rebuild",
      <Stale
        stateId="rebuild-source-changed"
        drawn={12}
        then={fail("SOURCE_CHANGED")}
      />,
      async (root) => {
        await rebuild(root);
        await find(root, "h3", "Rebuild stopped", 8000);
      }
    ),
    state(
      more,
      "rebuild-after",
      "Rebuilding, new tiles only",
      <Stale stateId="rebuild-after" drawn={12} then={pending} />,
      async (root) => {
        await rebuild(root);
        await click(root, "button", "After");
        await find(root, "strong", "Rebuilding tile 13 of 32");
      }
    ),
    state(
      more,
      "saving",
      "Saving the atlas",
      <Building stateId="saving" />,
      async (root) => {
        await find(root, "strong", "Checking the joins and saving", 8000);
      }
    ),
    state(
      more,
      "source-changed",
      "Texture changed while building",
      <Building
        stateId="source-changed"
        drawn={12}
        then={fail("SOURCE_CHANGED")}
      />,
      async (root) => {
        await find(root, "button", "Try again");
      }
    ),
  ],
};
