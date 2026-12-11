// @vitest-environment jsdom
import type { contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/palette-remap.json";
import { PaletteRemap } from "../src/renderer/features/editor/ui/palette-remap";

type Client = ContractRouterClient<typeof contract>;
describe("Palette remap", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("previews a chosen palette offline, requires a fresh preview after a failed apply, and shows the saved candidate", async () => {
    onlineManager.setOnline(false);
    const user = userEvent.setup();
    const context = {
      drawImage: vi.fn<() => void>(),
      clearRect: vi.fn<() => void>(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the drawing-surface methods used by the viewer are needed in jsdom.
      context as unknown as CanvasRenderingContext2D
    );
    vi.stubGlobal(
      "Image",
      class LoadedImage extends EventTarget {
        readonly naturalWidth = 4;
        readonly naturalHeight = 1;
        private value = "";
        get src() {
          return this.value;
        }
        set src(value: string) {
          this.value = value;
          this.dispatchEvent(new Event("load"));
        }
      }
    );
    vi.stubGlobal("requestAnimationFrame", () => 1);
    vi.stubGlobal("cancelAnimationFrame", () => {
      /* no frame delivered */
    });
    let saved: (typeof examples.result)[] = [];
    const abandonedPreview = Promise.withResolvers<typeof examples.preview>();
    const previewPaletteRemap = vi
      .fn<Client["editing"]["previewPaletteRemap"]>()
      .mockReturnValueOnce(abandonedPreview.promise)
      .mockResolvedValue(examples.preview);
    const applyPaletteRemap = vi
      .fn<Client["editing"]["applyPaletteRemap"]>()
      .mockRejectedValueOnce(new ORPCError("STALE_PREVIEW"))
      .mockImplementation(async () => {
        saved = [examples.result];
        return await Promise.resolve(examples.result);
      });
    const queries = createTanstackQueryUtils({
      editing: {
        previewPaletteRemap,
        applyPaletteRemap,
        listPaletteRemapResults: vi
          .fn<Client["editing"]["listPaletteRemapResults"]>()
          .mockImplementation(async () => await Promise.resolve(saved)),
        paletteRemapPreview: vi
          .fn<Client["editing"]["paletteRemapPreview"]>()
          .mockResolvedValue(examples.preview.afterPng),
      },
      styles: {
        listPalettes: vi
          .fn<Client["styles"]["listPalettes"]>()
          .mockResolvedValue([examples.result.palette]),
      },
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PaletteRemap
          editing={queries.editing}
          styles={queries.styles}
          projectId={examples.input.projectId}
          candidate={{
            ...examples.result.candidate,
            resultId: examples.input.resultId,
          }}
        />
      </QueryClientProvider>
    );
    const select = await screen.findByRole("combobox", {
      name: "Remap palette",
    });
    expect(screen.queryByText("Remap candidate saved.")).toBeNull();
    await screen.findByRole("option", { name: examples.result.palette.name });
    await user.selectOptions(select, examples.result.palette.id);
    await screen.findByText("Calculating palette remap…");
    // Re-selecting a palette must not join the abandoned editor preview.
    await user.selectOptions(select, "");
    await user.selectOptions(select, examples.result.palette.id);
    await screen.findByRole("img", { name: "Before remap preview" });
    await screen.findByRole("img", { name: "After remap preview" });
    abandonedPreview.resolve({ ...examples.preview, sha256: "f".repeat(64) });
    const apply = screen.getByRole<HTMLButtonElement>("button", {
      name: "Apply remap",
    });
    expect(apply.disabled).toBeFalsy();
    apply.focus();
    await user.keyboard("{Enter}");
    await screen.findByText(
      "The palette preview changed. Preview again before applying."
    );
    expect(apply.disabled).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Preview again" }));
    await waitFor(() => {
      expect(apply.disabled).toBeFalsy();
    });
    apply.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("Remap candidate saved.");
    await screen.findByRole("img", { name: "Saved remap result preview" });
    expect(applyPaletteRemap).toHaveBeenLastCalledWith(
      examples.applyInput,
      expect.anything()
    );
  });
});
