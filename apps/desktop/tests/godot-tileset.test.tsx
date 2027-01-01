// @vitest-environment jsdom
import type { contract } from "@gameartcraft/contracts";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GodotTilesetDelivery } from "../src/renderer/features/exports/ui/godot/godot-tileset-delivery";
import type { CoreQueryUtils } from "../src/renderer/ipc/client";
import {
  changedSource,
  fakeTilesetGodot,
  forestHills,
  grassPath,
  tilesetIds,
} from "./godot-tileset-fake";
import type { FakeTilesetGodot } from "./godot-tileset-fake";

type Client = ContractRouterClient<typeof contract>;

const project = {
  id: tilesetIds.projectId,
  name: "Ormancı",
  folder: "/games/ormanci/art",
  generationRecords: [],
};
const handleBack = vi.fn<() => void>();
const handleLeave = vi.fn<() => void>();

const answer =
  <I, O>(run: (input: I) => O, wait?: () => Promise<void>) =>
  async (input: I) => {
    await wait?.();
    return run(input);
  };

function mount(
  godot: FakeTilesetGodot,
  content = grassPath(1),
  step?: () => Promise<void>
) {
  const { handlers } = godot;
  const server = {
    exports: {
      godotTarget: answer(handlers.godotTarget),
      godotTileset: answer(handlers.godotTileset),
      godotTilesetPicture: answer(handlers.godotTilesetPicture),
      startGodotTileset: answer(handlers.startGodotTileset),
      advanceGodotTileset: answer(handlers.advanceGodotTileset, step),
      returnGodotTileset: answer(handlers.returnGodotTileset),
      recordGodotTilesetCheck: answer(handlers.recordGodotTilesetCheck),
    },
    tilesets: {
      terrainSource: answer(() => ({
        image: "data:image/png;base64,",
        width: 64,
        height: 64,
      })),
    },
  };
  const orpc: CoreQueryUtils = createTanstackQueryUtils(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- These screens call no other procedure.
    server as unknown as Client
  );
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <GodotTilesetDelivery
        orpc={orpc}
        project={project}
        place={{
          assetId: tilesetIds.assetId,
          revision: content.revision,
          resultId: content.revision.revisionId,
          name:
            content.rules.kind === "corners" ? "Grass Path" : "Forest Hills",
          pixelArt: true,
          onLeave: handleLeave,
          onBack: handleBack,
        }}
        chooseGodotRoot={async () => await Promise.resolve(null)}
        showDelivery={async () => await Promise.resolve(true)}
      />
    </QueryClientProvider>
  );
}

const title = async (name: string) =>
  await screen.findByRole("heading", { level: 1, name });
/** The files are compared and nothing is written yet. */
const prepared = async () =>
  await screen.findByRole("button", { name: /^(?:Deliver|Redeliver) /u });
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const region = (name: string) => screen.getByRole("region", { name });
const press = async (name: string | RegExp) => {
  await userEvent.click(button(name));
};
/** The cells of one ledger row. */
const row = (name: string) =>
  within(screen.getByRole("rowheader", { name }).closest("tr") ?? document.body)
    .getAllByRole("cell")
    .map(({ textContent }) => textContent);

/** A core that already delivered R1. */
function second(options: Parameters<typeof fakeTilesetGodot>[0] = {}) {
  const godot = fakeTilesetGodot(options);
  godot.deliver(options.revisions?.[0] ?? grassPath(1));
  return godot;
}

const answerPoint = async (point: string, name: string) => {
  await userEvent.click(
    within(screen.getByRole("radiogroup", { name: point })).getByRole("radio", {
      name,
    })
  );
};

describe("Godot tileset delivery", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("lists the files of a first delivery", async () => {
    mount(fakeTilesetGodot());
    await prepared();

    expect(
      [
        "gameartcraft/grass_path.png",
        "gameartcraft/grass_path.tres",
        "Your map",
      ].map(row)
    ).toStrictEqual([
      ["Nothing", "512 × 256 · 32 tiles", "New file"],
      ["Nothing", "TileSet · 2 terrains · 16 corner cases", "New file"],
      ["Not linked yet", "You link it in Godot", "Not seen"],
    ]);
  });

  it("tells a terrain's order and its edge on empty cells", async () => {
    mount(fakeTilesetGodot());
    await prepared();
    // Godot lists the lower terrain first.
    expect(region("Terrain rules").textContent).toContain("Dirt, Grass");
    expect(region("In your scene").textContent).toContain(
      "Grass on empty cells ends in Dirt. Paint Dirt first, or one cell past the map, to avoid that."
    );
  });

  it("delivers what the user looked at and shows the receipt", async () => {
    const godot = fakeTilesetGodot();
    mount(godot);
    await prepared();
    await press("Deliver 2 files");
    await title("Delivered to Godot");
    expect(row("gameartcraft/grass_path.tres").at(-1)).toBe("Verified");
    expect(region("Check in Godot").textContent).toContain(
      "we cannot see this"
    );
    expect(region("In your scene").textContent).toContain(
      "Set grass_path.tres as the Tile Set of a TileMapLayer"
    );
    expect(
      godot.calls.find(({ name }) => name === "startGodotTileset")?.input
    ).toStrictEqual({
      projectId: tilesetIds.projectId,
      assetId: tilesetIds.assetId,
      revisionId: tilesetIds.first,
      replaces: null,
      seen: "seen-0",
    });
    await press("Back to Grass Path");
    expect(handleBack).toHaveBeenCalledOnce();
  });

  it("says how to keep pixel art sharp when the project blurs it", async () => {
    mount(fakeTilesetGodot({ nearestFilter: false }));
    await prepared();
    expect(screen.getByText(/Texture Filter to Nearest/u)).toBeTruthy();
  });

  it("moves over the atlas with the keyboard and says what each corner joins", async () => {
    mount(fakeTilesetGodot());
    const first = await screen.findByRole("button", { name: "Tile 2, 1" });
    expect(first.getAttribute("aria-pressed")).toBe("true");
    // Tile 11 has Grass in its lower left and upper left corner.
    expect(
      screen.getByRole("img", {
        name: "upper left Grass, upper right Dirt, lower left Grass, lower right Dirt",
      })
    ).toBeTruthy();

    first.focus();
    await userEvent.keyboard("{ArrowRight}{ArrowUp}");
    expect(document.activeElement).toBe(button("Tile 3, 0"));
    expect(
      screen.getByRole("img", {
        name: "upper left Dirt, upper right Dirt, lower left Grass, lower right Grass",
      })
    ).toBeTruthy();
    await userEvent.keyboard("{End}{ArrowDown}");
    expect(document.activeElement).toBe(button("Tile 7, 3"));
  });

  it("marks sides and corners of a platform tile and jumps over empty cells", async () => {
    const hills = forestHills(1, { flatTop: 3, solid: 3 });
    mount(fakeTilesetGodot({ revisions: [hills] }), hills);
    // Tile 3 is the flat top: ground everywhere but above.
    const flatTop = await screen.findByRole("button", { name: "Tile 2, 0" });
    await userEvent.click(flatTop);
    expect(
      screen.getByRole("img", {
        name: "upper left open, top open, upper right open, left Forest hills, right Forest hills, lower left Forest hills, bottom Forest hills, lower right Forest hills",
      })
    ).toBeTruthy();

    // The cells between the set and its extra pictures hold nothing.
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(document.activeElement).toBe(button("Tile 2, 4"));
    expect(region("Selected tile").textContent).toContain(
      "An extra picture of tile 9, 0."
    );
    expect(screen.queryByRole("button", { name: "Tile 11, 1" })).toBeNull();
  });

  it("redelivers only the picture when the rules stay", async () => {
    const godot = second({
      scenes: { names: ["forest_level.tscn"], complete: true },
    });
    mount(godot, grassPath(2));
    await prepared();

    expect(
      screen.getByText(
        "New pictures, same 32 tile positions · nothing written yet"
      )
    ).toBeTruthy();
    expect(row("gameartcraft/grass_path.tres").slice(1)).toStrictEqual([
      "Not written · same rules",
      "Left alone",
    ]);
    expect(row("Tile positions")).toStrictEqual([
      "32",
      "32 · none moved or removed",
      "Same",
    ]);
    expect(row("1 scene names the TileSet")).toStrictEqual([
      "forest_level.tscn",
      "Not written · same path",
      "Left alone",
    ]);

    await press("Redeliver grass_path.png");
    await title("Delivered to Godot");
    expect(row("gameartcraft/grass_path.tres")[0]).toBe(
      "Not written · already right"
    );
  });

  it("says that the user's additions to the TileSet stay", async () => {
    const godot = second();
    godot.extend();
    mount(godot, grassPath(2));
    await prepared();
    expect(
      screen.getByText(/so what you added to it in Godot stays/u)
    ).toBeTruthy();
    expect(row("gameartcraft/grass_path.tres")[1]).toBe(
      "Not written · yours stay"
    );
  });

  it("counts the tiles it adds and says that none moves", async () => {
    const grown = forestHills(2, { flatTop: 3, solid: 3 });
    const godot = second({ revisions: [forestHills(1), grown] });
    godot.extend();
    mount(godot, grown);
    await prepared();

    expect(
      screen.getByText("6 new tiles, none moves · nothing written yet")
    ).toBeTruthy();
    expect(row("Tile positions")).toStrictEqual([
      "23",
      "29 · 6 new, none moved",
      "Added",
    ]);
    expect(
      screen.getByText(
        /Cells you painted keep their tiles\. What you added to it in Godot stays\./u
      )
    ).toBeTruthy();
    await press("Redeliver 2 files");
    await title("Delivered to Godot");
  });

  describe("an atlas that is out of date", () => {
    it("stops a delivery and leads to the rebuild", async () => {
      const savedAt = new Date().toISOString();
      const godot = second({ origin: changedSource(["upper"], savedAt) });
      mount(godot, grassPath(2));
      await title("This atlas is out of date");

      expect(
        screen.getByText("Its grass source changed · your Godot files did not")
      ).toBeTruthy();
      expect(row("Grass Path atlas").at(-1)).toBe("Out of date");
      expect(screen.queryByRole("button", { name: /eliver/u })).toBeNull();
      await press("Rebuild in Terrain");
      expect(handleBack).toHaveBeenCalledOnce();
    });

    it("replaces the receipt of a Revision whose source changed", async () => {
      mount(
        second({ origin: changedSource(["lower"], "2026-12-20T10:00:00Z") })
      );
      await title("This atlas is out of date");
      expect(region("Rebuild the atlas first").textContent).toContain(
        "old dirt"
      );
      expect(screen.queryByText("Delivered to Godot")).toBeNull();
    });

    it("names both sources", async () => {
      mount(
        fakeTilesetGodot({
          origin: changedSource(["upper", "lower"], "2026-12-20T10:00:00Z"),
        })
      );
      await title("This atlas is out of date");
      expect(
        screen.getByText(
          "Its grass and dirt sources changed · nothing was written"
        )
      ).toBeTruthy();
      expect(row("Grass in Grass Path").at(-1)).toBe("Out of date");
      expect(row("Dirt in Grass Path").at(-1)).toBe("Out of date");
    });
  });

  it.each([
    {
      problem: { kind: "empty" as const, places: [{ x: 2, y: 1 }] },
      summary: "1 tile is missing · nothing was written",
      check: "Every tile has a picture",
      found: "31 of 32 · tile 2, 1 is empty",
      fix: "Fill tile 2, 1",
    },
    {
      problem: {
        kind: "gone" as const,
        places: [
          { x: 0, y: 3 },
          { x: 1, y: 3 },
        ],
      },
      summary: "2 tiles are gone · nothing was written",
      check: "Tiles are in the same places",
      found: "2 tiles are gone",
      fix: "Bring back 2 tiles",
    },
    {
      problem: { kind: "tileSize" as const, delivered: 32 },
      summary: "The tile size changed · nothing was written",
      check: "Tile size",
      found: "64 × 64",
      fix: "Keep tiles of 32 × 32",
    },
  ])(
    "stops before writing: $summary",
    async ({ problem, summary, check, found, fix }) => {
      mount(second({ problems: [problem] }), grassPath(2));
      await title("Cannot deliver this atlas");
      expect(screen.getByText(summary)).toBeTruthy();
      expect(row(check).slice(1)).toStrictEqual([found, "Failed"]);
      expect(screen.getByRole("alert").textContent).toContain(fix);
      expect(screen.getByText("1 of 3 checks failed")).toBeTruthy();
      await press("Fix in Terrain");
      expect(handleBack).toHaveBeenCalledOnce();
    }
  );

  it("shows every problem at once", async () => {
    mount(
      second({
        problems: [
          { kind: "empty", places: [{ x: 2, y: 1 }] },
          { kind: "tileSize", delivered: 32 },
        ],
      }),
      grassPath(2)
    );
    await title("Cannot deliver this atlas");
    expect(screen.getByText("2 of 3 checks failed")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("2 things to fix");
    expect(button("Tile 2, 1, empty")).toBeTruthy();
  });

  it("finishes a delivery that stopped after its picture", async () => {
    const grown = forestHills(2, { flatTop: 3, solid: 3 });
    const godot = second({
      revisions: [forestHills(1), grown],
      // It holds the path, so it comes before the problem.
      problems: [{ kind: "tileSize", delivered: 32 }],
    });
    godot.deliver(grown, 1);
    mount(godot, grown);
    await title("Delivery not finished");
    expect(
      screen.getByText(/the brush doesn’t know the 6 new tiles yet/u)
    ).toBeTruthy();
    expect(screen.getByText(/We have not seen it in Godot\./u)).toBeTruthy();
    await press(/Finish: write forest_hills\.tres/u);
    await title("Cannot deliver this atlas");
  });

  it("puts the old files back when the user stops", async () => {
    const godot = second();
    const { promise, resolve } = Promise.withResolvers<null>();
    mount(godot, grassPath(2), async () => {
      await promise;
    });
    await prepared();
    await press("Redeliver grass_path.png");
    await title("Delivering to Godot");
    await press("Stop delivery");
    resolve(null);
    await title("Delivery stopped");
    expect(row("gameartcraft/grass_path.png").at(-1)).toBe("Put back");
    expect(row("gameartcraft/grass_path.tres").at(-1)).toBe("Left alone");
    await press("Deliver again");
    await title("Delivered to Godot");
  });

  it("asks before it writes over files that were edited outside", async () => {
    const godot = second();
    godot.edit({ tileSet: "edited" });
    mount(godot, grassPath(2));
    await waitFor(() => {
      expect(region("grass_path.tres was edited")).toBeTruthy();
    });
    expect(row("gameartcraft/grass_path.tres").slice(1)).toStrictEqual([
      "Not the file we wrote",
      "Edited",
    ]);
    const { textContent } = region("grass_path.tres was edited");
    expect(textContent).toContain(
      "your sources, layers, collisions and extra tiles go, and cells painted with them lose their tiles."
    );
    expect(textContent).toContain("A copy stays in the GameArtCraft project.");
    expect(region("We cannot see").textContent).toContain(
      "Cells painted with tiles you added in Godot lose them."
    );
    await press("Redeliver Grass Path");
    await title("Delivered to Godot");
  });

  it("says nothing about lost additions when only the picture was edited", async () => {
    const godot = second();
    godot.edit({ picture: "edited" });
    mount(godot, grassPath(2));
    await waitFor(() => {
      expect(region("grass_path.png was edited")).toBeTruthy();
    });
    expect(screen.getByText("The edit is still there")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/you added|extra tiles/u);
  });

  it("records what the user saw in Godot", async () => {
    const godot = second();
    mount(godot);
    await title("Delivered to Godot");
    await press("Record my check");
    await title("Record my check");
    await answerPoint("Terrain brush", "OK");
    await answerPoint("Joins", "Problem");
    expect(screen.getByText("2 of 4 checked")).toBeTruthy();
    await press("Save my check");
    await title("Checked in Godot");
    expect(
      screen.getByText(/Something was wrong in your Godot project: joins\./u)
    ).toBeTruthy();
    expect(godot.deliveries()[0]?.check?.results).toStrictEqual({
      import: "unchecked",
      brush: "ok",
      joins: "problem",
      map: "unchecked",
    });
  });

  it.each([
    [
      "TILESET_OUT_OF_DATE",
      "A source of this atlas changed. Rebuild the atlas first.",
    ],
    [
      "FILE_OCCUPIED",
      "Other files already use this tileset's names in the delivery folder. Move them or rename the tileset.",
    ],
  ])("says %s in words beside the files", async (code, message) => {
    const godot = fakeTilesetGodot();
    godot.refuse("startGodotTileset", code);
    mount(godot);
    await prepared();
    await press("Deliver 2 files");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(message);
  });
});
