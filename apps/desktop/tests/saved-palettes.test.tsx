// @vitest-environment jsdom
import type { Palette, contract } from "@gameartcraft/contracts";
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
import { SavedPalettes } from "../src/renderer/features/styles/ui/saved-palettes";

type Styles = ContractRouterClient<typeof contract>["styles"];

function setup() {
  let palettes: Palette[] = [];
  const listPalettes = vi
    .fn<Styles["listPalettes"]>()
    .mockImplementation(async () => await Promise.resolve(palettes));
  const savePalette = vi
    .fn<Styles["savePalette"]>()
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
  const { styles } = createTanstackQueryUtils({
    styles: { listPalettes, savePalette },
  });
  const renderFeature = () =>
    render(
      <QueryClientProvider client={client}>
        <SavedPalettes
          styles={styles}
          projectId={examples.listInput.projectId}
        />
      </QueryClientProvider>
    );
  return { mounted: renderFeature(), renderFeature, savePalette, listPalettes };
}

describe("Saved palettes", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("saves a named sixteen-color palette offline and allows selecting the same colors after reopening", async () => {
    onlineManager.setOnline(false);
    const user = userEvent.setup();
    const { mounted, renderFeature } = setup();
    await screen.findByText("No saved palettes yet.");
    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Palette name" })
    );
    await user.keyboard(examples.palette.name);
    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Palette colors" })
    );
    await user.paste(examples.palette.colors.join("\n"));
    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Save palette" })
    );
    await user.keyboard("{Enter}");
    await screen.findByText("Palette saved.");
    await screen.findByRole("list", { name: "Selected palette colors" });
    mounted.unmount();
    renderFeature();
    const picker = await screen.findByRole("combobox", {
      name: "Saved palette",
    });
    await user.selectOptions(picker, examples.palette.id);
    const swatches = within(
      screen.getByRole("list", { name: "Selected palette colors" })
    );
    expect(
      swatches.getAllByRole("listitem").map((item) => item.textContent)
    ).toStrictEqual(examples.palette.colors);
  });

  it("shows save failure without losing the draft and retries successfully", async () => {
    const { savePalette } = setup();
    savePalette.mockRejectedValueOnce(new ORPCError("WRITE_FAILED"));
    const user = userEvent.setup();
    await screen.findByText("No saved palettes yet.");
    await user.type(
      screen.getByRole("textbox", { name: "Palette name" }),
      examples.palette.name
    );
    await user.click(screen.getByRole("textbox", { name: "Palette colors" }));
    await user.paste("#nothex");
    const save = screen.getByRole<HTMLButtonElement>("button", {
      name: "Save palette",
    });
    expect(save.disabled).toBeTruthy();
    await user.clear(screen.getByRole("textbox", { name: "Palette colors" }));
    await user.paste(examples.palette.colors.join(" "));
    await user.click(save);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Could not save the palette.");
    expect(
      screen.getByRole<HTMLTextAreaElement>("textbox", {
        name: "Palette colors",
      }).value
    ).toBe(examples.palette.colors.join(" "));
    await user.click(save);
    await screen.findByText("Palette saved.");
  });
});
