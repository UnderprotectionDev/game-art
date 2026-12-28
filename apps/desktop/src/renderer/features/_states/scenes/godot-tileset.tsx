// Throwaway state workbench: Paper's 14.1 and 14.2 on a terrain and a platform
// set, against a stateful fake Godot core.
import type {
  GodotTilesetContent,
  GodotTilesetInput,
  GodotTilesetProblem,
} from "@gameartcraft/contracts";
import { useMemo } from "react";

import {
  changedSource,
  fakeTilesetGodot,
  forestHills,
  grassPath,
  tilesetIds,
} from "../../../../../tests/godot-tileset-fake";
import type {
  FakeTilesetGodot,
  FakeTilesetOptions,
} from "../../../../../tests/godot-tileset-fake";
import { GodotTilesetDelivery } from "../../exports/ui/godot/godot-tileset-delivery";
import { project } from "../fixtures";
import rebuiltAtlas from "../images/tilesets/terrain-grass-dirt-rebuilt.png?inline";
import grassAtlas from "../images/tilesets/terrain-grass-dirt.png?inline";
import { mockCore, pending } from "../mock-core";
import { click, staticAction } from "../play";
import type { Scene, StateDef } from "../workbench";
import { drawnTile, TilesetsShell } from "./terrain";
import { atlas23 } from "./tilesets-data";

const terrainAtlas = ({ revision }: GodotTilesetContent) =>
  revision.number === 1 ? grassAtlas : rebuiltAtlas;

/** The atlas as the core writes it: no gaps, and nothing at `holes`. */
async function writtenAtlas(
  { rules, tileSize, tiles, atlas }: GodotTilesetContent,
  src: string,
  holes: readonly { x: number; y: number }[]
) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = atlas.columns * tileSize;
  canvas.height = atlas.rows * tileSize;
  const context = canvas.getContext("2d");
  if (rules.kind === "corners") {
    context?.drawImage(image, 0, 0);
  } else {
    const draw = (from: number, to: number) => {
      const { pitch, columns } = atlas23;
      context?.drawImage(
        image,
        (from % columns) * pitch,
        Math.floor(from / columns) * pitch,
        tileSize,
        tileSize,
        (to % atlas.columns) * tileSize,
        Math.floor(to / atlas.columns) * tileSize,
        tileSize,
        tileSize
      );
    };
    for (let cell = 0; cell < rules.set; cell += 1) {
      draw(cell, cell);
    }
    for (let extra = 0; extra < tiles - rules.set; extra += 1) {
      draw(extra < rules.extras.flatTop ? 2 : 9, 47 + extra);
    }
  }
  for (const { x, y } of holes) {
    context?.clearRect(x * tileSize, y * tileSize, tileSize, tileSize);
  }
  return canvas.toDataURL("image/png");
}

interface Shown {
  godot: FakeTilesetGodot;
  contents: readonly GodotTilesetContent[];
  problems?: readonly GodotTilesetProblem[];
}

function Delivery({ id, shown }: { id: string; shown: Shown }) {
  const { godot, contents, problems = [] } = shown;
  const last = contents.at(-1) ?? grassPath(1);
  const core = useMemo(
    () =>
      mockCore(
        {
          "projects.current": () => project,
          "jobs.list": () => [],
          "library.list": () => [],
          "tilesets.terrainSource": async ({
            source,
            version,
          }: {
            source: string;
            version: string;
          }) =>
            await drawnTile(
              version === "now" ? rebuiltAtlas : grassAtlas,
              source === "upper" ? 16 : 1
            ),
          ...Object.fromEntries(
            Object.entries(godot.handlers).map(([name, handler]) => [
              `exports.${name}`,
              handler,
            ])
          ),
          "exports.godotTilesetPicture": async (input: GodotTilesetInput) => {
            const picture = godot.handlers.godotTilesetPicture(input);
            const content =
              contents.find(
                ({ revision }) => revision.revisionId === input.revisionId
              ) ?? last;
            return {
              ...picture,
              image: await writtenAtlas(
                content,
                content.rules.kind === "corners"
                  ? terrainAtlas(content)
                  : atlas23.src,
                content === last
                  ? problems.flatMap((problem) =>
                      problem.kind === "tileSize" ? [] : problem.places
                    )
                  : []
              ),
            };
          },
        },
        id
      ),
    [contents, godot, id, last, problems]
  );
  return (
    <TilesetsShell core={core}>
      <div className="tilesets-editor-surface">
        <GodotTilesetDelivery
          orpc={core}
          project={project}
          place={{
            assetId: tilesetIds.assetId,
            revision: last.revision,
            resultId: last.revision.revisionId,
            name: last.rules.kind === "corners" ? "Grass Path" : "Forest Hills",
            pixelArt: true,
            onLeave: staticAction,
            onBack: staticAction,
          }}
          chooseGodotRoot={async () => await pending()}
          showDelivery={async () => await pending()}
        />
      </div>
    </TilesetsShell>
  );
}

/** A core whose clock is set by hand. */
function dated(
  contents: readonly GodotTilesetContent[],
  options: FakeTilesetOptions = {}
) {
  let now = new Date("2026-12-18T15:20:00");
  const godot = fakeTilesetGodot({
    now: () => now,
    revisions: contents,
    ...options,
  });
  return {
    shown: { godot, contents, problems: options.problems } satisfies Shown,
    godot,
    today: (hours: number, minutes: number) => {
      now = new Date();
      now.setHours(hours, minutes);
    },
  };
}

const today = (hours: number, minutes: number) =>
  new Date(new Date().setHours(hours, minutes, 0, 0)).toISOString();

const terrain = [grassPath(1), grassPath(2)];
const hills = [forestHills(1), forestHills(2, { flatTop: 3, solid: 3 })];

const first = (content = grassPath(1), options?: FakeTilesetOptions) =>
  dated([content], options);

/** R1 was delivered on an earlier day. */
function second(contents = terrain, options: FakeTilesetOptions = {}) {
  const core = dated(contents, {
    scenes: { names: ["forest_level.tscn"], complete: true },
    ...options,
  });
  core.godot.deliver(contents[0]);
  return core;
}

const lastOf = ({ shown: { contents } }: ReturnType<typeof dated>) =>
  contents.at(-1) ?? grassPath(1);

/** The delivery of the last Revision stopped after its picture. */
function halfway(core: ReturnType<typeof dated>) {
  core.today(14, 32);
  const deliveryId = core.godot.deliver(lastOf(core), 1);
  core.godot.failWrite("tileSet", "DISK_FULL");
  core.godot.handlers.advanceGodotTileset({
    projectId: project.id,
    deliveryId,
  });
  return core.shown;
}

/** The last Revision is delivered too. */
function receipt(core = second()) {
  core.today(14, 36);
  core.godot.deliver(lastOf(core));
  return core.shown;
}

const terrainGroup = "Terrain";
const platformGroup = "Platform set";

const state =
  (group: string) =>
  (
    id: string,
    label: string,
    make: () => Shown,
    play?: StateDef["play"]
  ): StateDef => {
    let made: Shown | undefined;
    return {
      id,
      label,
      group,
      render: () => {
        made ??= make();
        return <Delivery id={id} shown={made} />;
      },
      play: async (root) => {
        await click(root, '[role="tab"]', /^Tilesets/u);
        await play?.(root);
      },
    };
  };
const terrainState = state(terrainGroup);
const platformState = state(platformGroup);

const openTab = (name: string | RegExp) => async (root: HTMLElement) => {
  await click(root, '[role="tab"]', name);
};
const deliver = async (root: HTMLElement) => {
  await click(root, "button", /^(?:Deliver|Redeliver) /u);
};

const edited = (change: Parameters<FakeTilesetGodot["edit"]>[0]) => () => {
  const { godot, shown } = second();
  godot.edit(change);
  return shown;
};
const stopping =
  (problems: GodotTilesetProblem[], contents = terrain) =>
  () =>
    second(contents, { problems }).shown;

export const godotTilesetScene: Scene = {
  id: "godot-tileset",
  title: "Godot tileset delivery",
  width: 1440,
  height: 900,
  states: [
    terrainState("first", "14.1 First delivery", () => first().shown),
    terrainState("redelivery", "14.1 Redelivery", () => second().shown),
    terrainState("out-of-date", "14.2 Source changed", () => {
      const { shown } = second(terrain, {
        origin: changedSource(["upper"], today(14, 5)),
      });
      return shown;
    }),
    terrainState(
      "problem-empty",
      "14.2 A tile is empty",
      stopping([{ kind: "empty", places: [{ x: 2, y: 1 }] }])
    ),
    terrainState(
      "writing",
      "Writing",
      () => {
        const { godot, shown } = first();
        const { advanceGodotTileset } = godot.handlers;
        godot.handlers.advanceGodotTileset = (input) =>
          godot.deliveries()[0]?.picture.state === "written"
            ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The second file is never done here.
              (pending() as never)
            : advanceGodotTileset(input);
        return shown;
      },
      deliver
    ),
    terrainState("receipt", "Receipt", () => receipt()),
    terrainState("first-receipt", "First receipt", () => receipt(first())),
    terrainState(
      "check-form",
      "Record my check",
      () => receipt(),
      async (root) => {
        await click(root, "button", "Record my check");
        await click(root, '[data-answer="ok"] [role="radio"]');
      }
    ),
    terrainState("checked", "Check recorded", () => {
      const { godot, shown } = first();
      godot.check(godot.deliver(shown.contents[0]), {
        import: "ok",
        brush: "ok",
        joins: "ok",
        map: "unchecked",
      });
      return shown;
    }),
    terrainState("failed", "Not finished", () => halfway(second())),
    terrainState("first-failed", "First delivery not finished", () =>
      halfway(first())
    ),
    terrainState("stopped", "Stopped", () => {
      const core = second();
      core.today(14, 32);
      core.godot.giveBack(core.godot.deliver(grassPath(2), 1));
      return core.shown;
    }),
    terrainState(
      "edited",
      "TileSet edited outside",
      edited({ tileSet: "edited" })
    ),
    terrainState(
      "picture-edited",
      "Atlas edited outside",
      edited({ picture: "edited" })
    ),
    terrainState(
      "missing",
      "Both files missing",
      edited({ picture: "missing", tileSet: "missing" })
    ),
    terrainState("extended", "Redelivery, own additions", () => {
      const { godot, shown } = second();
      godot.extend();
      return shown;
    }),
    terrainState("out-of-date-receipt", "Delivered, source changed", () => {
      const { shown } = second([grassPath(1)], {
        origin: changedSource(["lower"], today(14, 5)),
      });
      return shown;
    }),
    terrainState(
      "both-changed",
      "Both sources changed",
      () =>
        first(grassPath(1), {
          origin: changedSource(["upper", "lower"], today(14, 5)),
        }).shown
    ),
    terrainState(
      "problem-gone",
      "Tiles are gone",
      stopping([
        {
          kind: "gone",
          places: [
            { x: 0, y: 3 },
            { x: 1, y: 3 },
          ],
        },
      ])
    ),
    terrainState(
      "problem-size",
      "Another tile size",
      stopping([{ kind: "tileSize", delivered: 32 }])
    ),
    terrainState(
      "problems",
      "Several problems",
      stopping([
        { kind: "empty", places: [{ x: 2, y: 1 }] },
        { kind: "tileSize", delivered: 32 },
      ])
    ),
    terrainState(
      "sample",
      "Sample map",
      () => first().shown,
      openTab("Sample map")
    ),
    terrainState(
      "soft-default",
      "Project without nearest filter",
      () => first(grassPath(1), { nearestFilter: false }).shown
    ),
    terrainState(
      "refused",
      "Delivery refused",
      () => {
        const { godot, shown } = first();
        godot.refuse("startGodotTileset", "FILE_OCCUPIED");
        return shown;
      },
      deliver
    ),
    terrainState("unreadable", "Files can't be checked", () => {
      const { godot, shown } = first();
      godot.refuse("godotTileset", "HISTORY_UNREADABLE");
      return shown;
    }),

    platformState("set-first", "First delivery", () => first(hills[0]).shown),
    platformState(
      "set-extras",
      "First delivery, extra pictures",
      () => first(hills[1]).shown
    ),
    platformState(
      "set-atlas",
      "Atlas, extra picture",
      () => first(hills[1]).shown,
      async (root) => {
        await click(root, '[aria-label="Tile 3, 4"]');
      }
    ),
    platformState(
      "set-grown",
      "Redelivery, new tiles",
      () => second(hills).shown
    ),
    platformState("set-receipt", "Receipt, new tiles", () =>
      receipt(second(hills))
    ),
    platformState("set-failed", "Not finished, new tiles", () =>
      halfway(second(hills))
    ),
    platformState(
      "set-problem",
      "Tiles are gone",
      stopping(
        [
          {
            kind: "gone",
            places: [
              { x: 11, y: 3 },
              ...[0, 1, 2, 3, 4].map((x) => ({ x, y: 4 })),
            ],
          },
        ],
        [forestHills(1, { flatTop: 3, solid: 3 }), forestHills(2)]
      )
    ),
  ],
};
