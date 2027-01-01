// @vitest-environment jsdom
import type { SentTileset } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  cleanup,
  configure,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BuildingTerrain } from "../src/renderer/features/tilesets/ui/terrain/building-terrain";
import { OpenedTerrain } from "../src/renderer/features/tilesets/ui/terrain/opened-terrain";
import type { OpenedTerrainProps } from "../src/renderer/features/tilesets/ui/terrain/opened-terrain";
import type { TerrainEntry } from "../src/renderer/features/tilesets/ui/terrain/terrain-models";
import { tilesetListOptions } from "../src/renderer/features/tilesets/ui/tileset-data";
import {
  approvedAtlas,
  changedNow,
  newAtlas,
  oneBreak,
  oneFault,
  origin,
  plan,
  terrainCore,
} from "./terrain-core";
import { projectId, result, uuid } from "./tileset-core";

// 32 tiles arrive one after the other.
configure({
  asyncUtilTimeout: 4000,
  getElementError: (message) => new Error(message ?? "not found"),
});

type Core = ReturnType<typeof terrainCore>;
const button = async (name: string | RegExp) =>
  await screen.findByRole("button", { name });
const isOff = (element: HTMLElement) =>
  element.getAttribute("aria-disabled") === "true" ||
  element.hasAttribute("disabled");
const seen = async (text: string | RegExp) => {
  await waitFor(() => {
    expect(document.body.textContent).toMatch(text);
  });
};

const back = async () => await button("Tilesets");
const zoomed = () =>
  screen.getByRole("status", { name: "Current zoom" }).textContent;

/** The tiles on the sample ground, from the top left. */
const ground = () =>
  within(screen.getByRole("region", { name: "Sample ground" }))
    .getAllByTitle(/^Tile/u)
    .map(({ title }) => title)
    .join(" ");

function build(core: Core) {
  const onStop = vi.fn<() => void>();
  const onBuilt = vi.fn<(id: string) => void>();
  const { unmount } = render(
    <QueryClientProvider client={new QueryClient()}>
      <BuildingTerrain
        orpc={core.orpc}
        projectId={projectId}
        plan={plan}
        onStop={onStop}
        onBuilt={onBuilt}
      />
    </QueryClientProvider>
  );
  return { onStop, onBuilt, unmount };
}
/** The tiles the build asked for, one after the other. */
const drawn = ({ calls }: Core) =>
  calls.drawTerrain.mock.calls.flatMap(([{ tiles }]) => tiles);

/** The workspace keeps the saved list; `listed` reads it here. */
function List({ core }: { core: Core }) {
  useQuery(tilesetListOptions(core.orpc.tilesets, projectId));
  return null;
}

function open(
  core: Core,
  first: TerrainEntry,
  others: TerrainEntry[] = [],
  listed = false
) {
  const queries = new QueryClient();
  const calls = {
    changeSetAside: vi.fn<OpenedTerrainProps["changeSetAside"]>(),
    onClose: vi.fn<() => void>(),
    onEdit: vi.fn<OpenedTerrainProps["onEdit"]>(),
    onSend: vi.fn<() => void>(),
  };
  const view = (entry: TerrainEntry) => (
    <QueryClientProvider client={queries}>
      <OpenedTerrain
        orpc={core.orpc}
        projectId={projectId}
        entry={entry}
        terrains={[entry, ...others]}
        active
        {...calls}
      />
      {listed && <List core={core} />}
    </QueryClientProvider>
  );
  const { rerender } = render(view(first));
  return {
    ...calls,
    show: (entry: TerrainEntry) => {
      rerender(view(entry));
    },
  };
}

const sentAtlas: SentTileset = {
  assetId: plan.lower.revision.assetId,
  deliveryId: uuid("de1"),
  revision: { revisionId: plan.lower.revision.revisionId, number: 1 },
  resPath: "res://gameartcraft/grass_on_dirt.tres",
  deliveredAt: "2026-12-28T10:00:00Z",
};

describe("building a terrain", () => {
  afterEach(cleanup);

  it("draws the tiles one by one and saves them once", async () => {
    const core = terrainCore();
    const { onBuilt } = build(core);
    await waitFor(() => {
      expect(onBuilt).toHaveBeenCalledWith(uuid("c1"));
    });
    expect(drawn(core).filter((tile) => tile !== 16)).toStrictEqual(
      Array.from({ length: 32 }, (_, index) => index + 1).filter(
        (tile) => tile !== 16
      )
    );
    expect(core.calls.buildTerrain).toHaveBeenCalledOnce();
    expect(core.calls.buildTerrain.mock.calls[0]?.[0]).toMatchObject({
      input: {
        projectId,
        name: "Grass on dirt",
        sources: { upper: { sha256: plan.upper.sha256 } },
      },
    });
  });

  it("counts the tiles and stops without saving", async () => {
    const user = userEvent.setup();
    const core = terrainCore();
    const draw = core.calls.drawTerrain.getMockImplementation();
    core.calls.drawTerrain.mockImplementation(async (input) =>
      input.tiles[0] === 21
        ? await Promise.withResolvers<never>().promise
        : await (draw?.(input) ?? Promise.reject(new Error("no picture")))
    );
    const { onStop, unmount } = build(core);
    await seen("Building tile 21 of 32");
    expect(
      screen.getByRole("progressbar", { name: "Tiles done" }).ariaValueNow ??
        screen
          .getByRole("progressbar", { name: "Tiles done" })
          .getAttribute("aria-valuenow")
    ).toBe("20");
    await user.click(await button("Island"));
    await expect(
      screen.findByRole("region", { name: "Sample ground" })
    ).resolves.toBeTruthy();
    await user.click(await button("Stop"));
    expect(onStop).toHaveBeenCalledOnce();
    unmount();
    expect(core.calls.buildTerrain).not.toHaveBeenCalled();
  });

  it("goes on from the tile that failed", async () => {
    const user = userEvent.setup();
    const core = terrainCore();
    const draw = core.calls.drawTerrain.getMockImplementation();
    let broken = true;
    core.calls.drawTerrain.mockImplementation(async (input) => {
      if (input.tiles[0] === 8 && broken) {
        throw new ORPCError("SOURCE_CHANGED");
      }
      return await (draw?.(input) ?? Promise.reject(new Error("no picture")));
    });
    const { onBuilt } = build(core);
    await seen("Tile 8 couldn't be made");
    await seen("7 of 32");
    broken = false;
    await user.click(await button("Try again"));
    await waitFor(() => {
      expect(onBuilt).toHaveBeenCalledOnce();
    });
    expect(drawn(core).filter((tile) => tile === 1)).toHaveLength(1);
  });

  it("keeps the tiles when the disk is full and saves them again", async () => {
    const user = userEvent.setup();
    const core = terrainCore();
    core.calls.buildTerrain.mockRejectedValueOnce(
      new ORPCError("STORAGE_FULL", {
        data: { neededBytes: 9_200_000, freeBytes: 2_900_000 },
      })
    );
    const { onBuilt } = build(core);
    await seen("The atlas couldn't be saved");
    await seen("10 MB");
    await seen("2 MB");
    const before = drawn(core).length;
    await user.click(await button("Try again"));
    await waitFor(() => {
      expect(onBuilt).toHaveBeenCalledOnce();
    });
    expect(drawn(core)).toHaveLength(before);
    expect(core.calls.buildTerrain).toHaveBeenCalledTimes(2);
  });
});

describe("leaving while the finished atlas is saved", () => {
  afterEach(cleanup);

  it("waits for a new atlas and opens again when the save fails", async () => {
    const user = userEvent.setup();
    const core = terrainCore();
    const save = Promise.withResolvers<ReturnType<typeof result>>();
    core.calls.buildTerrain.mockReturnValueOnce(save.promise);
    const { onStop } = build(core);
    await seen("Checking the joins and saving");
    expect(isOff(await back())).toBeTruthy();
    await user.click(await back());
    expect(onStop).not.toHaveBeenCalled();
    save.reject(new ORPCError("WRITE_FAILED"));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch("Could not save the tileset");
    await user.click(await back());
    expect(onStop).toHaveBeenCalledOnce();
  });

  it("waits for a rebuilt atlas, but not for the list to show it", async () => {
    const user = userEvent.setup();
    const core = terrainCore();
    const save = Promise.withResolvers<ReturnType<typeof result>>();
    core.calls.derive.mockReturnValueOnce(save.promise);
    const { onClose } = open(core, approvedAtlas(changedNow));
    await user.click(await button("Rebuild atlas"));
    await seen("Checking the joins and saving");
    await user.click(await back());
    expect(onClose).not.toHaveBeenCalled();
    save.resolve(result("c2"));
    await waitFor(async () => {
      expect(isOff(await back())).toBeFalsy();
    });
    await user.click(await back());
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("an opened terrain", () => {
  afterEach(cleanup);

  it("walks the broken places on the ground", async () => {
    const user = userEvent.setup();
    open(
      terrainCore({ c1: { joins: oneBreak, faults: oneFault } }),
      newAtlas()
    );
    await seen("8 of 512 joins · place 1 of 3");
    await seen("27 of 64");
    await user.click(await button("Next place"));
    await seen("place 2 of 3");
    await user.click(await button("Previous place"));
    await user.click(await button("Previous place"));
    await seen("place 3 of 3");
    const dock = screen.getByRole("group", { name: "Tiles in the atlas" });
    expect(within(dock).getAllByRole("button")).toHaveLength(32);
    await user.click(screen.getByRole("switch", { name: "Only broken" }));
    expect(
      within(dock)
        .getAllByRole("button")
        .map((tile) => tile.getAttribute("aria-label"))
    ).toStrictEqual(["Tile 29, breaks on the right"]);
  });

  it("matches an edge and brings the old atlas back", async () => {
    const user = userEvent.setup();
    const core = terrainCore({
      c1: { joins: oneBreak, faults: oneFault },
      c2: { matched: { tile: 29, side: "right", pixels: 212 } },
    });
    const { show, changeSetAside } = open(core, newAtlas());
    await user.click(await button("Next place"));
    await user.click(await button("Match this edge"));
    await waitFor(() => {
      expect(core.calls.derive.mock.calls[0]?.[0]).toMatchObject({
        input: {
          resultId: uuid("c1"),
          step: { type: "matchEdge", tile: 29, side: "right" },
        },
      });
    });
    show(newAtlas("c2", { madeBy: "matchEdge", inputResultId: uuid("c1") }));
    await seen("tile 29 changed · place 2 of 3");
    await seen("212 of 4096");
    await user.click(await button("Undo"));
    expect(changeSetAside).toHaveBeenCalledWith([uuid("c2")], true);
  });

  it("approves an atlas with its breaks under a name", async () => {
    const user = userEvent.setup();
    const core = terrainCore({ c1: { joins: oneBreak, faults: oneFault } });
    open(core, newAtlas());
    await user.click(await button("Approve with 1 break"));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toMatch(/32 tiles.*8 joins/u);
    await user.click(
      within(dialog).getByRole("button", { name: "Approve new Asset" })
    );
    await waitFor(() => {
      expect(core.calls.approve.mock.calls[0]?.[0]).toMatchObject({
        input: {
          resultId: uuid("c1"),
          name: "Grass on dirt",
          acceptFaults: true,
        },
      });
    });
  });

  it("approves a corrected atlas without asking for a name", async () => {
    const user = userEvent.setup();
    const core = terrainCore();
    open(core, { ...approvedAtlas(), head: newAtlas("c3").head });
    await user.click(await button("Approve atlas"));
    await waitFor(() => {
      expect(core.calls.approve.mock.calls[0]?.[0]).toMatchObject({
        input: { resultId: uuid("c3"), acceptFaults: false },
      });
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows every join and finds the selected one on a ground", async () => {
    const user = userEvent.setup();
    open(
      terrainCore({ c1: { joins: oneBreak, faults: oneFault } }),
      newAtlas()
    );
    await user.click(await button("All joins"));
    await seen("broken join 1 of 8");
    await seen("248 of 256");
    expect(
      within(screen.getByRole("group", { name: "Side by side" })).getAllByRole(
        "button"
      )
    ).toHaveLength(16);
    expect(
      within(screen.getByRole("group", { name: "Stacked" })).getAllByRole(
        "button"
      )
    ).toHaveLength(14);
    await user.click(await button("Show all 256 stacked"));
    expect(
      within(screen.getByRole("group", { name: "Stacked" })).getAllByRole(
        "button"
      )
    ).toHaveLength(256);
    await user.click(await button("Next place"));
    await seen("broken join 2 of 8");
    await user.click(await button("Tiles 6 and 11"));
    await seen("6 and 11");
    await user.click(await button("Show on ground"));
    await expect(
      screen.findByRole("region", { name: "Sample ground" })
    ).resolves.toBeTruthy();
    await seen(/tile 6 is in \d+ place/u);
  });

  it("picks tiles with the keyboard and lets go with Escape", async () => {
    const user = userEvent.setup();
    open(terrainCore(), newAtlas());
    const tile = await button("Tile 13");
    tile.focus();
    await user.keyboard("{Enter}");
    await seen(/tile 13 is in \d+ places/u);
    await seen("Tile 13");
    await user.keyboard("{Escape}");
    await seen("repetition is yours to judge");
    expect(tile.getAttribute("aria-pressed")).toBe("false");
  });

  it("takes a number for the ground and goes back to the first", async () => {
    const user = userEvent.setup();
    open(
      terrainCore({ c1: { joins: oneBreak, faults: oneFault } }),
      newAtlas()
    );
    const seed = await screen.findByRole("textbox", { name: "Seed" });
    const first = ground();
    expect(isOff(await button("Reset"))).toBeTruthy();
    await user.clear(seed);
    await user.type(seed, "57{Enter}");
    await waitFor(() => {
      expect(ground()).not.toBe(first);
    });
    await user.click(await button("Reset"));
    await waitFor(() => {
      expect(ground()).toBe(first);
    });
    await user.click(await button("Shuffle"));
    await waitFor(() => {
      expect(ground()).not.toBe(first);
    });
  });

  it("prepares again only after a texture changed", async () => {
    const user = userEvent.setup();
    const core = terrainCore({ c1: { joins: oneBreak, faults: oneFault } });
    const { show } = open(core, newAtlas());
    expect(isOff(await button("Prepare again"))).toBeTruthy();
    show(newAtlas("c1", { terrain: origin(changedNow) }));
    await seen("File on disk now");
    await user.click(await button("Prepare again"));
    await waitFor(() => {
      expect(core.calls.derive.mock.calls[0]?.[0]).toMatchObject({
        input: {
          step: {
            type: "rebuild",
            sources: {
              upper: { sha256: changedNow.sha256 },
              lower: { sha256: plan.lower.sha256 },
            },
          },
        },
      });
    });
  });

  it("opens the atlas in the Editor", async () => {
    const user = userEvent.setup();
    const core = terrainCore({ c1: { joins: oneBreak, faults: oneFault } });
    const saved = result("c1");
    core.calls.record.mockResolvedValue({
      steps: [
        {
          schemaVersion: 1,
          kind: "local",
          result: saved,
          revision: null,
          correctionParent: null,
          targetSize: null,
          local: null,
        },
      ],
      generation: null,
      origin: "local",
      hasScaleInput: false,
      source: {
        sourceId: saved.sourceId,
        imagePath: saved.imagePath,
        sha256: saved.sha256,
      },
    });
    const { onEdit } = open(core, newAtlas());
    await user.click(await button("Open in Editor"));
    await waitFor(() => {
      expect(onEdit.mock.calls[0]?.[0]).toMatchObject({
        input: saved,
        origin: { title: "Edit Grass on dirt" },
      });
    });
  });

  it("changes the zoom", async () => {
    const user = userEvent.setup();
    open(terrainCore(), newAtlas());
    await user.click(await button("Zoom in"));
    expect(
      screen.getByRole("status", { name: "Current zoom" }).textContent
    ).toBe("2×");
    await user.click(await button("Zoom to 1:1"));
    expect(
      screen.getByRole("status", { name: "Current zoom" }).textContent
    ).toBe("1×");
  });

  it("says that an approved atlas is up to date", async () => {
    open(terrainCore(), approvedAtlas());
    await seen("Approved atlas, up to date");
    expect(screen.queryByRole("button", { name: /^Approve/u })).toBeNull();
    await expect(button("Open in Editor")).resolves.toBeTruthy();
  });

  it("sends an approved atlas and says which one the game has", async () => {
    const user = userEvent.setup();
    const core = terrainCore();
    core.calls.sentTilesets.mockResolvedValue([sentAtlas]);
    const { onSend } = open(core, approvedAtlas());
    await user.click(await button("Deliver to Godot…"));
    expect(onSend).toHaveBeenCalledOnce();
    await seen("You sent this atlas to res://gameartcraft/grass_on_dirt.tres.");
  });

  it("reads an unreadable atlas again", async () => {
    const user = userEvent.setup();
    const core = terrainCore();
    core.calls.inspect.mockRejectedValueOnce(
      new ORPCError("ARTIFACT_UNAVAILABLE")
    );
    open(core, newAtlas());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch("can't be read");
    await user.click(await button("Try again"));
    await seen("Every join matches");
  });
});

const stoneSnow = {
  ...approvedAtlas(),
  id: uuid("7e45"),
  name: "Stone Snow",
};
const atlasGround = () =>
  screen.queryByRole("region", { name: "In atlas, sample ground" });
/** The tiles of one of two grounds, from the top left. */
const groundOf = (name: string) =>
  within(screen.getByRole("region", { name: `${name}, sample ground` }))
    .getAllByTitle(/^Tile/u)
    .map(({ title }) => title)
    .join(" ");

const torn = (head: string) =>
  approvedAtlas({
    state: "unusable",
    reason: "seams",
    sha256: head.repeat(64),
  });

describe("a terrain whose texture changed", () => {
  afterEach(cleanup);
  const stale = approvedAtlas(changedNow);
  const rebuilt = {
    ...stale,
    head: newAtlas("c2", {
      madeBy: "rebuild",
      inputResultId: uuid("c9"),
      terrain: {
        ...origin(),
        upper: { ...origin().upper, sha256: changedNow.sha256 },
      },
    }).head,
  };

  it("starts nothing by itself and says which texture changed", async () => {
    const core = terrainCore();
    open(core, stale, [stoneSnow]);
    await seen("Grass changed after this atlas was made");
    await seen("Approved atlas, out of date");
    await seen(/File on disk nowsaved /u);
    await seen("dirt.png · unchanged");
    const others = await screen.findByRole("region", { name: "Other terrain" });
    expect(others.textContent).toMatch(/Stone Snow.*Up to date/u);
    expect(core.calls.drawTerrain).not.toHaveBeenCalled();
    expect(core.calls.derive).not.toHaveBeenCalled();
  });

  it("shows the atlas, the file as it is now, or both", async () => {
    const user = userEvent.setup();
    const core = terrainCore();
    open(core, stale);
    await seen("made with the older grass.png");
    await seen("grass.png, not in the atlas yet");
    expect(
      core.calls.terrainSource.mock.calls.map(([input]) => input)
    ).toContainEqual({
      projectId,
      resultId: uuid("c9"),
      source: "upper",
      version: "now",
    });
    await user.click(await button("File now"));
    expect(atlasGround()).toBeNull();
    await user.click(await button("In atlas"));
    expect(atlasGround()).not.toBeNull();
    expect(document.body.textContent).not.toMatch("not in the atlas yet");
  });

  it("reads an unusable file again when it is another one", async () => {
    const core = terrainCore();
    const reads = () =>
      core.calls.terrainSource.mock.calls.filter(
        ([{ version }]) => version === "now"
      ).length;
    const { show } = open(core, torn("1"));
    await waitFor(() => {
      expect(reads()).toBe(1);
    });
    show(torn("2"));
    await waitFor(() => {
      expect(reads()).toBe(2);
    });
  });

  it("keeps the ground, selected tile, and zoom from the old atlas to the new one", async () => {
    const user = userEvent.setup();
    const { show } = open(terrainCore(), stale);
    await user.click(await button("Zoom in"));
    await user.click(await button("Tile 13"));
    show(rebuilt);
    await seen("Rebuilt. Look before you approve");
    const tile = await button("Tile 13");
    expect(tile.getAttribute("aria-pressed")).toBe("true");
    expect(zoomed()).toBe("2×");
    const seed = screen.getByRole("textbox", { name: "Seed" });
    await user.clear(seed);
    await user.type(seed, "57{Enter}");
    const ground57 = groundOf("After");
    show(stale);
    await expect(button("Rebuild atlas")).resolves.toBeTruthy();
    expect(groundOf("In atlas")).toBe(ground57);
    expect(zoomed()).toBe("2×");
  });

  it("draws the new tiles and saves them in one step", async () => {
    const user = userEvent.setup();
    const core = terrainCore();
    const { show } = open(core, stale);
    await user.click(await button("Rebuild atlas"));
    await waitFor(() => {
      expect(core.calls.derive).toHaveBeenCalledOnce();
    });
    expect(drawn(core)).toStrictEqual(
      Array.from({ length: 32 }, (_, index) => index + 1)
    );
    const sources = {
      upper: {
        revision: changedNow.revision,
        sha256: changedNow.sha256,
      },
      lower: { revision: plan.lower.revision, sha256: plan.lower.sha256 },
    };
    expect(core.calls.drawTerrain.mock.calls[0]?.[0]).toMatchObject({
      resultId: uuid("c9"),
      sources,
    });
    expect(core.calls.derive.mock.calls[0]?.[0]).toMatchObject({
      input: { resultId: uuid("c9"), step: { type: "rebuild", sources } },
    });
    await user.click(await button("Before"));
    show(rebuilt);
    await seen("Rebuilt. Look before you approve");
    const before = await button("Before");
    expect(before.getAttribute("aria-pressed")).toBe("true");
    expect(core.calls.derive).toHaveBeenCalledOnce();
  });

  it("stops without saving and keeps the approved atlas", async () => {
    const user = userEvent.setup();
    const core = terrainCore();
    const draw = core.calls.drawTerrain.getMockImplementation();
    core.calls.drawTerrain.mockImplementation(async (input) =>
      input.tiles[0] === 13
        ? await Promise.withResolvers<never>().promise
        : await (draw?.(input) ?? Promise.reject(new Error("no picture")))
    );
    open(core, stale);
    await user.click(await button("Rebuild atlas"));
    await seen("Rebuilding tile 13 of 32");
    await seen("New tiles12 of 32");
    await user.click(await button("Stop"));
    await expect(button("Rebuild atlas")).resolves.toBeTruthy();
    expect(core.calls.derive).not.toHaveBeenCalled();
  });

  it("says how much space is missing and tries again with the same files", async () => {
    const user = userEvent.setup();
    const core = terrainCore();
    core.calls.derive.mockRejectedValueOnce(
      new ORPCError("STORAGE_FULL", {
        data: { neededBytes: 1_900_000, freeBytes: 400_000 },
      })
    );
    open(core, stale);
    await user.click(await button("Rebuild atlas"));
    await seen("The new atlas couldn't be saved");
    await seen("Needed2 MB");
    await seen("Free0 MB");
    await seen("Approved atlasunchanged");
    await user.click(await button("Try again"));
    await waitFor(() => {
      expect(core.calls.derive).toHaveBeenCalledTimes(2);
    });
    const [first, second] = core.calls.derive.mock.calls;
    expect(second?.[0]).toStrictEqual(first?.[0]);
  });

  it("reads the list again when a texture changed during the rebuild", async () => {
    const user = userEvent.setup();
    const core = terrainCore();
    core.calls.drawTerrain.mockRejectedValueOnce(
      new ORPCError("SOURCE_CHANGED")
    );
    const { show } = open(core, stale, [], true);
    await user.click(await button("Rebuild atlas"));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch("A source texture changed");
    await waitFor(() => {
      expect(core.calls.list).toHaveBeenCalledTimes(2);
    });
    const newest = { ...changedNow, sha256: "f".repeat(64) };
    show(approvedAtlas(newest));
    await user.click(await button("Try again"));
    await waitFor(() => {
      expect(
        core.calls.drawTerrain.mock.lastCall?.[0].sources.upper.sha256
      ).toBe(newest.sha256);
    });
  });

  it.each([
    ["missing", "grass.png is not in the project folder"],
    ["unreadable", "grass.png can't be read as a picture"],
    ["size", "grass.png has another tile size now"],
    ["seams", "grass.png no longer repeats on every side"],
  ] as const)(
    "blocks the rebuild when a texture is %s",
    async (reason, text) => {
      const core = terrainCore();
      core.calls.terrainSource.mockImplementation(async ({ version }) =>
        version === "now"
          ? await Promise.reject(new ORPCError("SOURCE_UNAVAILABLE"))
          : await Promise.withResolvers<never>().promise
      );
      open(core, approvedAtlas({ state: "unusable", reason }));
      expect(isOff(await button("Rebuild atlas"))).toBeTruthy();
      await seen("Grass can't be used now");
      await seen(text);
      await seen("grass.png can't be shown.");
      expect(document.body.textContent).not.toMatch("not in the atlas yet");
    }
  );

  it("compares the new atlas with the approved one on the same ground", async () => {
    const user = userEvent.setup();
    const core = terrainCore();
    open(core, rebuilt);
    await seen("512 of 512");
    await screen.findByRole("region", { name: "Before, sample ground" });
    const first = groundOf("After");
    expect(groundOf("Before")).toBe(first);
    await user.click(await button("Shuffle"));
    await waitFor(() => {
      expect(groundOf("After")).not.toBe(first);
    });
    expect(groundOf("Before")).toBe(groundOf("After"));
    await user.click(await button("Approve atlas"));
    await waitFor(() => {
      expect(core.calls.approve.mock.calls[0]?.[0]).toMatchObject({
        input: { resultId: uuid("c2"), acceptFaults: false },
      });
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("blocks approval when a rebuilt atlas changes again", async () => {
    const core = terrainCore();
    const changedAgain = { ...changedNow, sha256: "f".repeat(64) };
    open(core, {
      ...rebuilt,
      head: newAtlas("c2", {
        madeBy: "rebuild",
        inputResultId: uuid("c9"),
        terrain: {
          ...origin(),
          upper: {
            ...origin().upper,
            sha256: changedNow.sha256,
            now: changedAgain,
          },
        },
      }).head,
    });
    const approve = await button("Approve atlas");
    expect(isOff(approve)).toBeTruthy();
    await userEvent.click(approve);
    expect(core.calls.approve).not.toHaveBeenCalled();
    await expect(button("Rebuild again")).resolves.toBeTruthy();
  });

  it("says that the game keeps the atlas that was sent before", async () => {
    const core = terrainCore();
    core.calls.sentTilesets.mockResolvedValue([sentAtlas]);
    open(core, rebuilt);
    const godot = await screen.findByRole("region", { name: "Godot" });
    expect(godot.textContent).toContain("Older atlas");
    expect(godot.textContent).toContain(
      "Approving here does not send the new one."
    );
  });

  it.each([
    ["is gone", torn("f")],
    ["can be read again", stale],
  ])("asks for the delivery of an atlas whose texture %s", async (_, entry) => {
    const user = userEvent.setup();
    const { onSend } = open(terrainCore(), entry);
    await seen("Approved atlas, out of date");
    await user.click(await button("Deliver to Godot…"));
    expect(onSend).toHaveBeenCalledOnce();
  });

  it("sets the new atlas aside", async () => {
    const user = userEvent.setup();
    const { changeSetAside, show } = open(terrainCore(), rebuilt);
    await user.click(await button("Discard new atlas"));
    expect(changeSetAside).toHaveBeenCalledWith([uuid("c2")], true);
    show(stale);
    await expect(button("Rebuild atlas")).resolves.toBeTruthy();
  });

  it("opens the usual review when a rebuilt atlas has a break", async () => {
    open(terrainCore({ c2: { joins: oneBreak, faults: oneFault } }), rebuilt);
    await expect(button("Approve with 1 break")).resolves.toBeTruthy();
    await expect(button("Match this edge")).resolves.toBeTruthy();
  });
});
