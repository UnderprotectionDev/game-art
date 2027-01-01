// @vitest-environment jsdom
import type { CodexDiagnosis, Tileset } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BuildingTerrainProps } from "../src/renderer/features/tilesets/ui/terrain/building-terrain";
import type { OpenedTerrainProps } from "../src/renderer/features/tilesets/ui/terrain/opened-terrain";
import { TilesetsWorkspace } from "../src/renderer/features/tilesets/ui/tilesets-workspace";
import type { TilesetsWorkspaceProps } from "../src/renderer/features/tilesets/ui/tilesets-workspace";
import {
  fakeCore,
  project,
  projectId,
  result,
  savedCandidate,
  savedTerrain,
  savedTexture,
  savedTileset,
  seamless,
  slots,
  tilesetJob,
  uuid,
} from "./tileset-core";

vi.mock(
  import("../src/renderer/features/tilesets/ui/terrain/building-terrain"),
  () => ({
    BuildingTerrain: ({ plan, onStop, onBuilt }: BuildingTerrainProps) => (
      <section aria-label="Building">
        {plan.name}: {plan.upper.name} on {plan.lower.name}
        <button type="button" onClick={onStop}>
          Stop
        </button>
        <button
          type="button"
          onClick={() => {
            onBuilt(uuid("bb01"));
          }}
        >
          Finish
        </button>
      </section>
    ),
  })
);
vi.mock(
  import("../src/renderer/features/tilesets/ui/terrain/opened-terrain"),
  () => ({
    OpenedTerrain: ({ entry, onClose, onMakePlatform }: OpenedTerrainProps) => (
      <section aria-label="Opened terrain">
        {entry.name}
        <button type="button" onClick={onClose}>
          Close
        </button>
        <button type="button" onClick={onMakePlatform}>
          Make a Platform
        </button>
      </section>
    ),
  })
);

const grass = savedTexture("0a01", "a001", "Grass");
const dirt = savedTexture("0a02", "a002", "Dirt");
const cobble = savedTexture("0a03", "a003", "Cobblestone", { size: 128 });
const looks = { a001: seamless, a002: seamless, a003: seamless };
const coreWith = (
  tilesets: Tileset[],
  more: Parameters<typeof fakeCore>[0] = {}
) => fakeCore({ tilesets, looks, ...more });

const signedOut: CodexDiagnosis = {
  diagnosticId: "11111111-1111-4111-8111-111111111111",
  canSignIn: true,
  capabilityCheckFailed: false,
  status: "noSession",
  executable: "/fixture/codex",
  version: "0.174.0",
  imageGenerationCapability: true,
  imageToolStatus: "verified",
};

function open(
  core: ReturnType<typeof fakeCore>,
  props: Partial<TilesetsWorkspaceProps> = {}
) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TilesetsWorkspace
        orpc={core.orpc}
        project={project}
        active
        diagnosis={signedOut}
        setAside={new Set()}
        changeSetAside={vi.fn<TilesetsWorkspaceProps["changeSetAside"]>()}
        openConnection={vi.fn<() => void>()}
        deliverPicture={vi.fn<(revisionId: string) => void>()}
        renderGodot={() => null}
        renderEditor={({ input, origin: { onBack: handleBack } }) => (
          <section aria-label="Image editor">
            {input.imagePath}
            <button
              type="button"
              onClick={() => {
                handleBack();
              }}
            >
              Back
            </button>
          </section>
        )}
        {...props}
      />
    </QueryClientProvider>
  );
}

const button = async (name: string | RegExp) =>
  await screen.findByRole("button", { name });
async function openTerrain(
  core: ReturnType<typeof fakeCore>,
  props?: Partial<TilesetsWorkspaceProps>
) {
  const user = userEvent.setup();
  open(core, props);
  await user.click(await button(/^Terrain.*Joins textures/u));
  return user;
}
const select = async (name: RegExp) =>
  await screen.findByRole("combobox", { name });
const build = async () => await button("Build 32 tiles");
const reason = async () => {
  const submit = await build();
  const id = submit.getAttribute("aria-describedby") ?? "";
  return document.querySelector(`#${CSS.escape(id)}`)?.textContent;
};
const ready = async () => await screen.findByText(/^Preview from/u);
const lastDraw = (core: ReturnType<typeof fakeCore>) =>
  core.calls.drawTerrain.mock.calls.at(-1)?.[0].sources;

async function openMisfit(core = coreWith([grass, dirt, cobble])) {
  const user = await openTerrain(core);
  await user.click(await select(/Below/u));
  await user.click(await screen.findByRole("option", { name: /Cobble/u }));
  await screen.findByRole("heading", {
    name: "The tiles are different sizes",
  });
  return user;
}

describe("new terrain", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
    vi.restoreAllMocks();
  });

  it("starts with two approved textures that fit and shows why", async () => {
    const core = coreWith([cobble, grass, dirt]);
    await openTerrain(core);
    await expect(select(/On top.*Grass.*64 × 64/u)).resolves.toBeTruthy();
    await expect(select(/Below.*Dirt.*64 × 64/u)).resolves.toBeTruthy();
    await ready();
    const rules = screen.getByRole("region", {
      name: "These two fit together",
    });
    expect(
      within(rules)
        .getAllByRole("listitem")
        .map(({ textContent }) => textContent)
    ).toStrictEqual([
      expect.stringMatching(/Both approved.*Yes/u),
      expect.stringMatching(/Same tile size.*64 × 64/u),
      expect.stringMatching(/Same art type.*Pixel art/u),
      expect.stringMatching(/Repeat on every side.*Yes/u),
    ]);
    await expect(button(/^Grass on dirt.*Draft$/u)).resolves.toBeTruthy();
  });

  it("draws all 32 tiles from the two files and draws again after a swap", async () => {
    const core = coreWith([grass, dirt]);
    const user = await openTerrain(core);
    await ready();
    expect(core.calls.drawTerrain).toHaveBeenCalledOnce();
    expect(core.calls.drawTerrain.mock.calls[0]?.[0]).toMatchObject({
      projectId,
      sources: {
        upper: { sha256: "a001".padEnd(64, "0") },
        lower: { sha256: "a002".padEnd(64, "0") },
      },
      tiles: Array.from({ length: 32 }, (_, index) => index + 1),
    });
    await user.click(await button("Swap"));
    await expect(select(/On top.*Dirt/u)).resolves.toBeTruthy();
    await screen.findByText(/^Preview from dirt\.png and grass\.png/u);
    expect(lastDraw(core)?.upper.sha256).toBe("a002".padEnd(64, "0"));
    await user.click(await button("Swap"));
    await screen.findByText(/^Preview from grass\.png and dirt\.png/u);
    expect(core.calls.drawTerrain).toHaveBeenCalledTimes(2);
  });

  it("picks a texture with the keyboard and trades places when it is taken", async () => {
    const core = coreWith([grass, dirt]);
    const user = await openTerrain(core);
    const upper = await select(/On top.*Grass/u);
    upper.focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("option", { name: /Dirt/u });
    await user.keyboard("{ArrowDown}{Enter}");
    await expect(select(/On top.*Dirt/u)).resolves.toBeTruthy();
    await expect(select(/Below.*Grass/u)).resolves.toBeTruthy();
  });

  it("keeps the picked textures while another kind is open", async () => {
    const core = coreWith([grass, dirt]);
    const user = await openTerrain(core);
    await ready();
    await user.click(await button("Swap"));
    await user.click(await button("Make a Platform"));
    await expect(
      screen.findByRole("textbox", { name: "Surface" })
    ).resolves.toBeTruthy();
    await user.click(await button(/^Terrain/u));
    await expect(select(/On top.*Dirt/u)).resolves.toBeTruthy();
  });

  it("lists the 32 tiles", async () => {
    const user = await openTerrain(coreWith([grass, dirt]));
    await ready();
    await user.click(await button("32 tiles"));
    expect(
      within(
        screen.getByRole("list", { name: "Tiles in the set" })
      ).getAllByRole("listitem")
    ).toHaveLength(32);
  });

  it("names a texture that waits for its approval and leaves it out", async () => {
    const waiting = savedTexture("10b1", "c401", "Moss", {
      revisions: [],
      candidates: [savedCandidate(1, "c401"), savedCandidate(2, "c402")],
    });
    const core = coreWith([waiting, grass, dirt], {
      jobs: [
        tilesetJob("10b1", [slots.done(1, "c401"), slots.done(2, "c402")], {
          name: "Moss",
          content: {
            kind: "texture",
            description: "Moss",
            repeats: "everySide",
          },
        }),
      ],
    });
    const user = await openTerrain(core);
    await screen.findByText("Moss isn't in the list yet");
    expect(
      screen.getByText("Approve one of its 2 candidates to use it here.")
    ).toBeTruthy();
    await user.click(await select(/On top/u));
    await screen.findByRole("option", { name: /Grass/u });
    expect(screen.queryByRole("option", { name: /Moss/u })).toBeNull();
  });

  describe("textures that don't fit", () => {
    it("turns the build off and says why", async () => {
      const core = coreWith([grass, dirt, cobble]);
      const user = await openMisfit(core);
      expect(screen.getByText("64 and 128")).toBeTruthy();
      await expect(reason()).resolves.toBe(
        "Use two textures with the same tile size first."
      );
      await user.click(await build());
      expect(screen.queryByRole("region", { name: "Building" })).toBeNull();
    });

    it("picks the texture it offers", async () => {
      const user = await openMisfit();
      await user.click(await button("Use Dirt"));
      await ready();
      await expect(select(/Below.*Dirt/u)).resolves.toBeTruthy();
    });

    it("opens a smaller version in the Editor and leaves the original", async () => {
      const core = coreWith([grass, dirt, cobble]);
      core.calls.derive.mockResolvedValue({
        ...result("d001"),
        imagePath: "assets/smaller.png",
      });
      const user = await openMisfit(core);
      await user.click(await button("Open in Editor"));
      const editor = await screen.findByRole("region", {
        name: "Image editor",
      });
      expect(editor.textContent).toContain("assets/smaller.png");
      expect(core.calls.derive).toHaveBeenCalledExactlyOnceWith({
        input: {
          projectId,
          resultId: uuid("a003"),
          expectedSha256: "b".repeat(64),
          step: { type: "resize", tileSize: 64 },
        },
      });
      expect(core.calls.approve).not.toHaveBeenCalled();
    });

    it("says that the new size could not be saved", async () => {
      const core = coreWith([grass, dirt, cobble]);
      core.calls.derive.mockRejectedValue(new Error("lost"));
      const user = await openMisfit(core);
      await user.click(await button("Open in Editor"));
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toBe(
        "The new size could not be made. Nothing was changed."
      );
    });

    it("offers to read a texture again before it can be made smaller", async () => {
      const core = coreWith([grass, dirt, cobble], {
        looks: { ...looks, a003: "RESULT_UNREADABLE" },
      });
      const user = await openMisfit(core);
      await screen.findByRole("alert");
      expect(
        screen.queryByRole("button", { name: "Open in Editor" })
      ).toBeNull();
      core.state.looks = looks;
      await user.click(await button("Try again"));
      await expect(button("Open in Editor")).resolves.toBeTruthy();
    });

    it("refuses a texture with matching edges that Rust finds ineligible", async () => {
      const core = coreWith([grass, dirt], {
        looks: { ...looks, a001: { ...seamless, terrainEligible: false } },
      });
      await openTerrain(core);
      await screen.findByText("Needs an opaque, repeating texture");
      await expect(reason()).resolves.toBe(
        "Use two textures that repeat on every side first."
      );
      expect(core.calls.drawTerrain).not.toHaveBeenCalled();
    });

    it("refuses a texture that only repeats sideways", async () => {
      const path = savedTexture("0a04", "a004", "Path", {
        repeats: "sideways",
      });
      await openTerrain(coreWith([path, grass]));
      await screen.findByRole("heading", {
        name: "Path only repeats sideways",
      });
      await expect(reason()).resolves.toBe(
        "Use two textures that repeat on every side first."
      );
    });
  });

  describe("build", () => {
    it("works offline and without an AI connection, and a stop keeps the draft", async () => {
      onlineManager.setOnline(false);
      const core = coreWith([grass, dirt]);
      const user = await openTerrain(core);
      await ready();
      await user.click(await button("Swap"));
      await screen.findByText(/^Preview from dirt/u);
      await user.click(await build());
      const building = await screen.findByRole("region", { name: "Building" });
      expect(building.textContent).toContain("Dirt on grass: Dirt on Grass");
      expect(core.calls.start).not.toHaveBeenCalled();
      await user.click(await button("Stop"));
      await expect(select(/On top.*Dirt/u)).resolves.toBeTruthy();
    });

    it("opens the saved terrain, and closing it leads back to the form", async () => {
      const core = coreWith([grass, dirt]);
      const user = await openTerrain(core);
      await ready();
      await user.click(await build());
      core.state.tilesets = [
        savedTerrain("bb01", "Grass on dirt"),
        grass,
        dirt,
      ];
      await user.click(await button("Finish"));
      const opened = await screen.findByRole("region", {
        name: "Opened terrain",
      });
      expect(opened.textContent).toContain("Grass on dirt");
      expect(screen.queryByRole("button", { name: "New tileset" })).toBeNull();
      await user.click(await button("Close"));
      await expect(
        button(/^Grass on dirt.*Terrain · 32 tiles.*1 to review$/u)
      ).resolves.toBeTruthy();
    });
  });

  it("opens the form for a platform from a terrain", async () => {
    const user = userEvent.setup();
    open(coreWith([savedTerrain("bb01", "Grass on dirt")]), {
      request: { tilesetId: uuid("bb01"), screen: "review" },
    });
    await user.click(await button("Make a Platform"));
    const platform = await button(/^Platform/u);
    expect(platform.getAttribute("aria-pressed")).toBe("true");
  });

  describe("tileset list", () => {
    it("shows what each saved terrain needs, in the saved order", async () => {
      const core = coreWith(
        [
          savedTerrain("bb01", "New"),
          grass,
          savedTerrain("bb02", "Broken"),
          savedTerrain("bb03", "Good", { approved: true }),
          dirt,
          savedTerrain("bb04", "Old", {
            approved: true,
            now: { state: "unusable", reason: "missing" },
          }),
        ],
        { coverFaults: { bb02: 2 } }
      );
      open(core);
      await button(/^Broken.*2 tiles break$/u);
      const rows = screen
        .getAllByRole("button")
        .map(({ textContent }) => textContent)
        .filter((text) => /32 tiles|Texture ·/u.test(text));
      expect(rows).toStrictEqual([
        expect.stringMatching(/^New.*1 to review$/u),
        expect.stringMatching(/^Grass/u),
        expect.stringMatching(/^Broken.*2 tiles break$/u),
        expect.stringMatching(/^Good.*Approved$/u),
        expect.stringMatching(/^Dirt/u),
        expect.stringMatching(/^Old.*Out of date$/u),
      ]);
    });

    it("opens a terrain that another tab asks for", async () => {
      open(coreWith([savedTerrain("bb01", "Grass on dirt")]), {
        request: { tilesetId: uuid("bb01"), screen: "review" },
      });
      await expect(
        screen.findByRole("region", { name: "Opened terrain" })
      ).resolves.toBeTruthy();
    });
  });

  describe("without a preview", () => {
    it("asks for textures when none is approved", async () => {
      const user = await openTerrain(coreWith([]));
      await screen.findByRole("heading", {
        name: "A terrain joins two approved textures",
      });
      await expect(reason()).resolves.toBe("Approve two textures first.");
      await user.click(await button("Make a Texture"));
      await expect(
        screen.findByRole("textbox", { name: "Describe the ground" })
      ).resolves.toBeTruthy();
    });

    it("says that the list could not be read, not that it is empty", async () => {
      const core = coreWith([grass, dirt]);
      core.calls.list.mockRejectedValue(new ORPCError("PROJECT_REQUIRED"));
      await openTerrain(core);
      await screen.findByRole("heading", {
        name: "Your textures could not be read",
      });
      expect(screen.queryByText("No approved texture")).toBeNull();
      expect(screen.getAllByText("Could not be read")).toHaveLength(2);
    });

    it("blocks the build until a failed preview was drawn again", async () => {
      const core = coreWith([grass, dirt]);
      core.calls.drawTerrain.mockRejectedValueOnce(new Error("lost"));
      const user = await openTerrain(core);
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain("could not draw the preview");
      await expect(reason()).resolves.toBe("Look at the preview first.");
      await user.click(
        within(alert).getByRole("button", { name: "Try again" })
      );
      await ready();
    });

    it("reads a source again that changed after the list was read", async () => {
      const core = coreWith([grass, dirt]);
      core.calls.drawTerrain.mockRejectedValueOnce(
        new ORPCError("SOURCE_CHANGED")
      );
      const user = await openTerrain(core);
      const again = await button("Look again");
      core.state.looks = { ...looks, a009: seamless };
      core.state.tilesets = [savedTexture("0a01", "a009", "Grass"), dirt];
      await user.click(again);
      await ready();
      expect(lastDraw(core)?.upper.sha256).toBe("a009".padEnd(64, "0"));
    });
  });

  it("leaves out a texture whose approved Revision is gone", async () => {
    await openTerrain(
      coreWith([grass, savedTileset("0a05", { ...dirt, revisions: [] })])
    );
    await expect(
      screen.findByText("One is approved. You need one more.")
    ).resolves.toBeTruthy();
  });
});
