// @vitest-environment jsdom
import { listPalettesResultSchema } from "@gameartcraft/contracts";
import type {
  DamagedPalette,
  Palette,
  contract,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/palettes.json";
import { ArtDirection } from "../src/renderer/features/styles/ui/art-direction";
import { useSaveShortcut } from "../src/renderer/shortcuts";

type Client = ContractRouterClient<typeof contract>;

function setup(
  initialPalettes: Palette[] = [],
  listError?: ORPCError<string, unknown>,
  damaged: DamagedPalette[] = []
) {
  let palettes = initialPalettes;
  const listPalettes = vi
    .fn<Client["styles"]["listPalettes"]>()
    .mockImplementation(
      async () => await Promise.resolve({ palettes, damaged })
    );
  if (listError) {
    listPalettes.mockRejectedValueOnce(listError);
  }
  const savePalette = vi
    .fn<Client["styles"]["savePalette"]>()
    .mockImplementation(async (input) => {
      const palette = {
        id: examples.palette.id,
        name: input.name,
        colors: input.colors,
      };
      palettes = [palette];
      return await Promise.resolve(palette);
    });
  const client = new QueryClient();
  const { styles, jobs } = createTanstackQueryUtils({
    styles: {
      listPalettes,
      savePalette,
      getStyleProfile: vi
        .fn<Client["styles"]["getStyleProfile"]>()
        .mockResolvedValue(null),
      saveStyleProfile: vi.fn<Client["styles"]["saveStyleProfile"]>(),
    },
    jobs: {
      referencePreview: vi.fn<Client["jobs"]["referencePreview"]>(),
      list: vi.fn<Client["jobs"]["list"]>().mockResolvedValue([]),
    },
  });
  const renderFeature = () =>
    render(
      <QueryClientProvider client={client}>
        <ArtDirection
          styles={styles}
          jobs={jobs}
          project={{
            id: examples.listInput.projectId,
            name: "Offline art",
            folder: "/test",
            generationRecords: [],
          }}
        />
      </QueryClientProvider>
    );
  return { mounted: renderFeature(), renderFeature, savePalette, listPalettes };
}

function SaveKeys() {
  useSaveShortcut();
  return null;
}

function paletteNameInput() {
  return screen.getByRole<HTMLInputElement>("textbox", {
    name: "Palette name",
  });
}

describe("Saved palettes", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("reports damaged palette files alongside a selectable healthy palette", async () => {
    const listing = listPalettesResultSchema.parse(examples.listResult);
    if ("Err" in listing) {
      throw new Error("Expected a palette listing");
    }
    const { damaged } = listing.Ok;
    setup([examples.palette], undefined, damaged);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: /Select palette Ember 16/u })
    );
    expect(
      screen
        .getByRole("button", { name: /Select palette Ember 16/u })
        .getAttribute("aria-pressed")
    ).toBe("true");
    const notice = within(
      screen.getByRole("complementary", { name: "Art Direction records" })
    ).getByRole("status");
    expect(within(notice).getByText("2 palettes unavailable")).toBeTruthy();
    expect(within(notice).getByText("Record file can't be read")).toBeTruthy();
    expect(
      within(notice).getByText("Saved by a newer version of GameArtCraft")
    ).toBeTruthy();
    for (const item of damaged) {
      expect(within(notice).getByText(item.recordPath)).toBeTruthy();
    }
    expect(within(notice).getByText("Files were left unchanged.")).toBeTruthy();
  });

  it("saves a named sixteen-colour palette offline and selects the same colors after reopening", async () => {
    onlineManager.setOnline(false);
    const user = userEvent.setup();
    const { mounted, renderFeature, savePalette } = setup();
    await screen.findByText("No palettes yet");
    await user.click(
      within(screen.getByRole("complementary")).getByRole("button", {
        name: "New palette",
      })
    );
    await user.type(
      screen.getByRole("textbox", { name: "Palette name" }),
      examples.palette.name
    );
    await user.click(screen.getByRole("textbox", { name: "Hex" }));
    await user.paste(examples.palette.colors.join(" "));
    const save = screen.getByRole("button", { name: "Save palette" });
    save.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("Saved to project");
    expect(savePalette).toHaveBeenCalledWith(
      {
        projectId: examples.listInput.projectId,
        name: examples.palette.name,
        colors: examples.palette.colors,
      },
      expect.anything()
    );
    mounted.unmount();
    renderFeature();
    await user.click(
      await screen.findByRole("button", { name: /Select palette Ember 16/u })
    );
    const swatches = within(
      await screen.findByRole("list", { name: "Selected palette colors" })
    );
    expect(
      swatches
        .getAllByRole("button")
        .map((item) => item.querySelector(".sr-only")?.textContent)
    ).toStrictEqual(
      examples.palette.colors.map(
        (hex, i) => `Color ${i + 1}: ${hex.toUpperCase()}`
      )
    );
  });

  it("saves a named palette with Ctrl+S from its name", async () => {
    const { savePalette } = setup();
    render(<SaveKeys />);
    const user = userEvent.setup();
    await user.click(
      within(screen.getByRole("complementary")).getByRole("button", {
        name: "New palette",
      })
    );
    await user.keyboard("{Control>}s{/Control}");
    expect(savePalette).not.toHaveBeenCalled();
    await user.type(paletteNameInput(), "Moss{Control>}s{/Control}");
    await screen.findByText("Saved to project");
    expect(savePalette).toHaveBeenCalledOnce();
  });

  it("says in the profile that an unsaved palette has to be saved first", async () => {
    setup();
    const user = userEvent.setup();
    const sidebar = within(screen.getByRole("complementary"));
    await user.click(sidebar.getByRole("button", { name: "New palette" }));
    await user.type(paletteNameInput(), "Moss");
    await user.click(sidebar.getByRole("button", { name: /No profile/u }));
    await user.click(screen.getByRole("button", { name: "Create profile" }));
    expect(
      screen.getByText("Save “Moss” under Palettes to choose it here")
    ).toBeTruthy();
    await user.click(screen.getByRole("combobox", { name: "Profile palette" }));
    const unsaved = await screen.findByRole("option", {
      name: "Moss · not saved yet",
    });
    expect(unsaved.getAttribute("aria-disabled")).toBe("true");
  });

  it("opens a new palette while a saved palette has unsaved edits", async () => {
    setup([examples.palette]);
    const user = userEvent.setup();
    const sidebar = within(screen.getByRole("complementary"));
    await user.click(await screen.findByRole("button", { name: "Add color" }));
    // The new color's value is ready to be typed over.
    await user.keyboard("DEADBE");

    await user.click(sidebar.getByRole("button", { name: "New palette" }));
    expect(paletteNameInput().value).toBe("");
    expect(
      screen.getByRole("list", { name: "Draft palette colors" }).children
    ).toHaveLength(1);
    await user.type(paletteNameInput(), "Moss");
    await user.click(
      sidebar.getByRole("button", { name: /Select palette Ember 16/u })
    );
    expect(paletteNameInput().value).toBe("Ember 16");
    expect(
      screen.getByRole<HTMLInputElement>("textbox", { name: "Hex" }).value
    ).toBe("DEADBE");
    await user.click(sidebar.getByRole("button", { name: "New palette" }));
    expect(paletteNameInput().value).toBe("Moss");
  });

  it("can create a palette when saved palettes cannot be listed", async () => {
    const readError = new ORPCError("READ_FAILED");
    const { listPalettes } = setup([], readError);
    const user = userEvent.setup();
    await screen.findByText("Could not read saved palettes.");
    await user.click(screen.getByRole("button", { name: "New palette" }));
    await user.type(paletteNameInput(), "Moss");
    listPalettes.mockRejectedValueOnce(readError);
    await user.click(screen.getByRole("button", { name: "Save palette" }));
    await screen.findByText("Saved to project");
    await user.click(
      screen.getByRole("button", { name: "Retry saved palettes" })
    );
    await expect(
      screen.findByRole("list", { name: "Selected palette colors" })
    ).resolves.toBeDefined();
  });

  it("saves a three-digit hex as the full color", async () => {
    const { savePalette } = setup([examples.palette]);
    const user = userEvent.setup();
    const list = await screen.findByRole("list", {
      name: "Selected palette colors",
    });
    const [swatch] = within(list).getAllByRole("button");
    if (swatch === undefined) {
      throw new Error("Missing swatch");
    }
    await user.click(swatch);
    // The swatch the user pressed keeps the keyboard focus in the draft.
    expect(document.activeElement?.getAttribute("aria-pressed")).toBe("true");
    const hex = screen.getByRole<HTMLInputElement>("textbox", { name: "Hex" });
    await user.clear(hex);
    await user.type(hex, "#0f8");
    await user.tab();
    expect(hex.value).toBe("00ff88");
    await user.click(screen.getByRole("button", { name: "Save palette" }));
    await screen.findByText("Saved to project");
    expect(savePalette.mock.lastCall?.[0].colors[0]).toBe("#00ff88");
  });

  it("supports individual color editing, validation, failure recovery and cancellation", async () => {
    const { savePalette } = setup();
    savePalette.mockRejectedValueOnce(new ORPCError("WRITE_FAILED"));
    const user = userEvent.setup();
    await screen.findByText("No palettes yet");
    await user.click(
      within(screen.getByRole("complementary")).getByRole("button", {
        name: "New palette",
      })
    );
    await user.type(
      screen.getByRole("textbox", { name: "Palette name" }),
      examples.palette.name
    );
    const hex = screen.getByRole<HTMLInputElement>("textbox", { name: "Hex" });
    await user.clear(hex);
    await user.type(hex, "nothex");
    const save = screen.getByRole<HTMLButtonElement>("button", {
      name: "Save palette",
    });
    expect(save.disabled).toBeTruthy();
    await user.click(hex);
    await user.paste(examples.palette.colors.join(" "));
    await user.click(screen.getByRole("button", { name: "Add color" }));
    await user.click(screen.getByRole("button", { name: "Remove color" }));
    await user.click(save);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Could not save the palette.");
    expect(
      screen.getByRole("list", { name: "Draft palette colors" }).children
    ).toHaveLength(16);
    await user.click(save);
    await screen.findByText("Saved to project");
    await user.click(screen.getByRole("button", { name: "Add color" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      screen.getByRole("list", { name: "Selected palette colors" }).children
    ).toHaveLength(16);
  });
});
