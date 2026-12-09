// @vitest-environment jsdom
import type { contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/palette-lock.json";
import imported from "../../../packages/contracts/tests/fixtures/png-import.json";
import { PaletteLock } from "../src/renderer/features/editor/ui/palette-lock";

type Client = ContractRouterClient<typeof contract>;
const preview = examples.preview.dataUrl;
describe("Palette Lock", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("selects a named saved palette, applies the lock offline by keyboard, and shows the saved result", async () => {
    onlineManager.setOnline(false);
    const user = userEvent.setup();
    let results: (typeof examples.result)[] = [];
    const applyPaletteLock = vi
      .fn<Client["editing"]["applyPaletteLock"]>()
      .mockImplementation(async () => {
        results = [examples.result];
        return await Promise.resolve(examples.result);
      });
    const listPaletteLockResults = vi
      .fn<Client["editing"]["listPaletteLockResults"]>()
      .mockImplementation(async () => await Promise.resolve(results));
    const queries = createTanstackQueryUtils({
      editing: {
        applyPaletteLock,
        listPaletteLockResults,
        paletteLockPreview: vi
          .fn<Client["editing"]["paletteLockPreview"]>()
          .mockResolvedValue(preview),
      },
      styles: {
        listPalettes: vi
          .fn<Client["styles"]["listPalettes"]>()
          .mockResolvedValue([examples.result.palette]),
        savePalette: vi.fn<Client["styles"]["savePalette"]>(),
      },
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PaletteLock
          editing={queries.editing}
          styles={queries.styles}
          projectId={examples.input.projectId}
          candidate={imported.candidate}
        />
      </QueryClientProvider>
    );
    const select = await screen.findByRole("combobox", {
      name: "Palette for lock",
    });
    const checkbox = screen.getByRole("checkbox", { name: "Palette Lock" });
    const apply = screen.getByRole<HTMLButtonElement>("button", {
      name: "Apply palette settings",
    });
    checkbox.focus();
    await user.keyboard(" ");
    expect(apply.disabled).toBeTruthy();
    await user.selectOptions(select, examples.result.palette.id);
    await waitFor(() => {
      expect(apply.disabled).toBeFalsy();
    });
    applyPaletteLock.mockRejectedValueOnce(
      new ORPCError("PALETTE_UNAVAILABLE")
    );
    apply.focus();
    await user.keyboard("{Enter}");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Choose a saved palette");
    apply.focus();
    await user.keyboard("{Enter}");
    const image = await screen.findByRole("img", {
      name: "Palette lock result preview",
    });
    expect(image.getAttribute("src")).toBe(preview);
    expect(screen.getByText("Palette Lock verified")).toBeTruthy();
    expect(applyPaletteLock).toHaveBeenLastCalledWith(
      examples.input,
      expect.anything()
    );
  });

  it("never labels an unavailable result as verified", async () => {
    const queries = createTanstackQueryUtils({
      editing: {
        applyPaletteLock: vi.fn<Client["editing"]["applyPaletteLock"]>(),
        listPaletteLockResults: vi
          .fn<Client["editing"]["listPaletteLockResults"]>()
          .mockResolvedValue([examples.result]),
        paletteLockPreview: vi
          .fn<Client["editing"]["paletteLockPreview"]>()
          .mockRejectedValue(new ORPCError("ARTIFACT_UNAVAILABLE")),
      },
      styles: {
        listPalettes: vi
          .fn<Client["styles"]["listPalettes"]>()
          .mockResolvedValue([examples.result.palette]),
        savePalette: vi.fn<Client["styles"]["savePalette"]>(),
      },
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PaletteLock
          editing={queries.editing}
          styles={queries.styles}
          projectId={examples.input.projectId}
          candidate={imported.candidate}
        />
      </QueryClientProvider>
    );
    await expect(
      screen.findByText("Saved result preview unavailable.")
    ).resolves.toBeTruthy();
    expect(screen.queryByText("Palette Lock verified")).toBeNull();
  });
});
