// @vitest-environment jsdom
import {
  integerScaleResultSchema,
  pixelGridResultSchema,
} from "@gameartcraft/contracts";
import type { contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import scaleExamples from "../../../packages/contracts/tests/fixtures/integer-scale.json";
import examples from "../../../packages/contracts/tests/fixtures/pixel-grid.json";
import importExample from "../../../packages/contracts/tests/fixtures/png-import.json";
import { IntegerScaleControls } from "../src/renderer/features/editor/ui/integer-scale";
import { PixelGridEditor } from "../src/renderer/features/editor/ui/pixel-grid";

type Client = ContractRouterClient<typeof contract>;

function setupGridEditor(inspection = examples.inspection) {
  onlineManager.setOnline(false);
  const user = userEvent.setup();
  // jsdom has no Canvas 2D implementation. A narrow drawing-surface fake
  // observes attachment/cleanup through the frame queue and draw boundary.
  const draws = vi.fn<() => void>();
  const context = {
    clearRect: vi.fn<() => void>(),
    drawImage: draws,
    beginPath: vi.fn<() => void>(),
    moveTo: vi.fn<() => void>(),
    lineTo: vi.fn<() => void>(),
    stroke: vi.fn<() => void>(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- jsdom has no 2D context; only the drawing methods exposed by this controller are used.
    context as unknown as CanvasRenderingContext2D
  );
  vi.stubGlobal(
    "Image",
    class LoadedImage extends EventTarget {
      readonly naturalWidth = 2;
      readonly naturalHeight = 2;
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
  const callbacks = new Map<number, FrameRequestCallback>();
  let sequence = 0;
  vi.stubGlobal("requestAnimationFrame", (draw: FrameRequestCallback) => {
    sequence += 1;
    callbacks.set(sequence, draw);
    return sequence;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => {
    callbacks.delete(id);
  });
  const parsed = pixelGridResultSchema.parse({ Ok: examples.result });
  if (!("Ok" in parsed)) {
    throw new Error("Invalid fixture");
  }
  const result = parsed.Ok;
  const applyPixelGrid = vi.fn<Client["editing"]["applyPixelGrid"]>();
  applyPixelGrid.mockRejectedValueOnce(new ORPCError("WRITE_FAILED"));
  applyPixelGrid.mockResolvedValueOnce(result);
  const queries = createTanstackQueryUtils({
    editing: {
      inspectPixelGrid: vi
        .fn<Client["editing"]["inspectPixelGrid"]>()
        .mockResolvedValue(inspection),
      gridSourcePreview: vi
        .fn<Client["editing"]["gridSourcePreview"]>()
        .mockResolvedValue(importExample.preview.dataUrl),
      applyPixelGrid,
      listPixelGridResults: vi
        .fn<Client["editing"]["listPixelGridResults"]>()
        .mockImplementation(
          async () =>
            await Promise.resolve(
              applyPixelGrid.mock.calls.length > 1 ? [result] : []
            )
        ),
      applyIntegerScale: vi.fn<Client["editing"]["applyIntegerScale"]>(),
      listIntegerScaleResults: vi
        .fn<Client["editing"]["listIntegerScaleResults"]>()
        .mockResolvedValue([]),
      integerScalePreview: vi.fn<Client["editing"]["integerScalePreview"]>(),
      pixelGridPreview: vi
        .fn<Client["editing"]["pixelGridPreview"]>()
        .mockResolvedValue(importExample.preview.dataUrl),
    },
    styles: {
      listPalettes: vi
        .fn<Client["styles"]["listPalettes"]>()
        .mockResolvedValue([]),
    },
  });
  render(
    <StrictMode>
      <QueryClientProvider client={new QueryClient()}>
        <PixelGridEditor
          editing={queries.editing}
          styles={queries.styles}
          projectId={examples.input.projectId}
          candidate={importExample.candidate}
        />
      </QueryClientProvider>
    </StrictMode>
  );
  return { user, draws, callbacks, applyPixelGrid };
}

describe("pixel grid editor", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("prepares an uncertain Source locally, retains warnings, and remounts the editor", async () => {
    const { user, draws, callbacks, applyPixelGrid } = setupGridEditor();
    const open = screen.getByRole("button", { name: "Correct pixel grid" });
    await user.click(open);
    await screen.findByText(
      "Grid uncertain — review the estimate or enter a manual grid."
    );
    await screen.findByRole("img", { name: "Source grid overlay" });
    expect(callbacks.size).toBe(1);
    await user.click(screen.getByRole("button", { name: "Close grid editor" }));
    expect(callbacks.size).toBe(0);
    await user.click(open);
    await screen.findByRole("img", { name: "Source grid overlay" });
    // The Strict Mode ref replay and remount leave one live drawing callback.
    for (const draw of callbacks.values()) {
      draw(0);
    }
    callbacks.clear();
    await user.click(screen.getByRole("checkbox", { name: "Manual grid" }));
    // A burst of field updates before animation paint still schedules one
    // draw in the Strict Mode reattached canvas.
    const pitch = screen.getByRole("spinbutton", { name: "Grid pitch X" });
    await user.clear(pitch);
    await user.type(pitch, "1.75");
    for (const draw of callbacks.values()) {
      draw(0);
    }
    callbacks.clear();
    expect(draws).toHaveBeenCalledTimes(2);
    const apply = await screen.findByRole("button", {
      name: "Apply grid correction",
    });
    apply.focus();
    await user.keyboard("{Enter}");
    await screen.findByText(
      "Could not save the grid correction. Check storage and permissions."
    );
    expect(applyPixelGrid).toHaveBeenCalledWith(
      {
        ...examples.input,
        manualGrid: { pitchX: 1.75, pitchY: 1, phaseX: 0, phaseY: 0 },
      },
      expect.anything()
    );
    await user.click(screen.getByRole("checkbox", { name: "Manual grid" }));
    apply.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("Result 32 × 32 px");
    await screen.findByText(
      "Grid uncertain — area-sampled candidate; review required."
    );
    expect(applyPixelGrid).toHaveBeenLastCalledWith(
      examples.input,
      expect.anything()
    );
  });

  it("blocks invalid form values and submits corrected dimensions", async () => {
    const { user, applyPixelGrid } = setupGridEditor();
    await user.click(
      screen.getByRole("button", { name: "Correct pixel grid" })
    );
    const width = await screen.findByRole("spinbutton", {
      name: "Target width",
    });
    const apply = screen.getByRole("button", { name: "Apply grid correction" });
    await user.clear(width);
    expect(apply).toHaveProperty("disabled", true);
    await user.keyboard("{Enter}");
    expect(applyPixelGrid).not.toHaveBeenCalled();
    await user.type(width, "32");
    apply.focus();
    await user.keyboard("{Enter}");
    await screen.findByText(
      "Could not save the grid correction. Check storage and permissions."
    );
    expect(applyPixelGrid).toHaveBeenCalledWith(
      examples.input,
      expect.anything()
    );
  });

  it("returns from zoom to one drawing pixel per Source pixel across display scales", async () => {
    const { user, callbacks } = setupGridEditor();
    const queries = new Map<string, EventTarget>();
    vi.stubGlobal("matchMedia", (query: string) => {
      const target = new EventTarget();
      queries.set(query, target);
      return target;
    });
    vi.stubGlobal("devicePixelRatio", 2);
    await user.click(
      screen.getByRole("button", { name: "Correct pixel grid" })
    );
    const sourceView = within(
      await screen.findByRole("group", { name: "Source view" })
    );
    await sourceView.findByText("Actual Size 2 × 2 px");
    const sourceCanvas = sourceView.getByRole<HTMLCanvasElement>("img", {
      name: "Source grid overlay",
    });
    await user.click(sourceView.getByRole("button", { name: "4×" }));
    for (const draw of callbacks.values()) {
      draw(0);
    }
    callbacks.clear();
    expect(sourceCanvas.style.width).toBe("4px");
    const actualSize = sourceView.getByRole("button", { name: "1:1" });
    actualSize.focus();
    await user.keyboard("{Enter}");
    for (const draw of callbacks.values()) {
      draw(0);
    }
    callbacks.clear();
    expect({
      active: actualSize.getAttribute("aria-pressed"),
      width: sourceCanvas.width,
      height: sourceCanvas.height,
      cssWidth: sourceCanvas.style.width,
      cssHeight: sourceCanvas.style.height,
    }).toStrictEqual({
      active: "true",
      width: 2,
      height: 2,
      cssWidth: "1px",
      cssHeight: "1px",
    });
    vi.stubGlobal("devicePixelRatio", 1);
    queries.get("(resolution: 2dppx)")?.dispatchEvent(new Event("change"));
    for (const draw of callbacks.values()) {
      draw(0);
    }
    callbacks.clear();
    expect({
      active: actualSize.getAttribute("aria-pressed"),
      width: sourceCanvas.width,
      cssWidth: sourceCanvas.style.width,
    }).toStrictEqual({ active: "true", width: 2, cssWidth: "2px" });
    expect(
      screen.getByRole<HTMLInputElement>("spinbutton", {
        name: "Target width",
      }).value
    ).toBe("32");
  });

  it("processes a grid pointer movement once after Strict Mode reattachment", async () => {
    const { user } = setupGridEditor();
    const open = screen.getByRole("button", { name: "Correct pixel grid" });
    await user.click(open);
    await screen.findByRole("img", { name: "Source grid overlay" });
    await user.click(screen.getByRole("button", { name: "Close grid editor" }));
    await user.click(open);
    const canvas = await screen.findByRole<HTMLCanvasElement>("img", {
      name: "Source grid overlay",
    });
    await user.click(screen.getByRole("checkbox", { name: "Manual grid" }));
    // jsdom does not perform layout or pointer capture.
    const capture = vi.fn<(pointerId: number) => void>();
    Object.defineProperty(canvas, "setPointerCapture", { value: capture });
    const bounds = vi
      .spyOn(canvas, "getBoundingClientRect")
      .mockReturnValue(new DOMRect(0, 0, 100, 100));
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 10, clientY: 10 });
    expect(capture).toHaveBeenCalledExactlyOnceWith(1);
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 23, clientY: 10 });
    expect(bounds).toHaveBeenCalledOnce();
    expect(
      screen.getByRole<HTMLInputElement>("spinbutton", { name: "Grid phase X" })
        .value
    ).toBe("0.25");
    fireEvent.pointerUp(canvas, { pointerId: 1 });
  });

  it("does not offer 1:1 for a preview whose decoded dimensions differ from the Source", async () => {
    const { user } = setupGridEditor({
      ...examples.inspection,
      source: { ...examples.inspection.source, width: 320, height: 96 },
    });
    await user.click(
      screen.getByRole("button", { name: "Correct pixel grid" })
    );
    const sourceView = within(
      await screen.findByRole("group", { name: "Source view" })
    );
    await sourceView.findByText(
      "Image preview unavailable or dimensions do not match the saved image."
    );
    expect(sourceView.queryByText("Actual Size 320 × 96 px")).toBeNull();
    expect(
      sourceView.getByRole<HTMLButtonElement>("button", { name: "1:1" })
        .disabled
    ).toBeTruthy();
  });

  it("scales only the corrected Candidate offline and shows saved verification or failure", async () => {
    onlineManager.setOnline(false);
    const user = userEvent.setup();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const scale = integerScaleResultSchema.parse({ Ok: scaleExamples.result });
    if (!("Ok" in scale)) {
      throw new Error("Invalid scale fixture");
    }
    const applyIntegerScale = vi
      .fn<Client["editing"]["applyIntegerScale"]>()
      .mockRejectedValueOnce(new ORPCError("WRITE_FAILED"))
      .mockResolvedValueOnce(scale.Ok);
    const queries = createTanstackQueryUtils({
      editing: {
        applyIntegerScale,
        listIntegerScaleResults: vi
          .fn<Client["editing"]["listIntegerScaleResults"]>()
          .mockImplementation(
            async () =>
              await Promise.resolve(
                applyIntegerScale.mock.calls.length > 1 ? [scale.Ok] : []
              )
          ),
        integerScalePreview: vi
          .fn<Client["editing"]["integerScalePreview"]>()
          .mockResolvedValue(importExample.preview.dataUrl),
      },
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <IntegerScaleControls
          editing={queries.editing}
          projectId={scaleExamples.input.projectId}
          candidate={examples.result.candidate}
        />
      </QueryClientProvider>
    );
    const factor = await screen.findByRole("spinbutton", {
      name: "Integer scale factor",
    });
    await user.clear(factor);
    await user.type(factor, "1.5");
    const scaleButton = screen.getByRole<HTMLButtonElement>("button", {
      name: "Apply integer scale",
    });
    expect(scaleButton.disabled).toBeTruthy();
    await user.clear(factor);
    await user.type(factor, "2");
    await screen.findByText("Target 64 × 64 px");
    scaleButton.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("Could not save and verify the scaled Candidate.");
    scaleButton.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("Scaled result 64 × 64 px");
    await screen.findByText("Verified 2 × 2 RGBA blocks");
    expect(applyIntegerScale).toHaveBeenLastCalledWith(
      scaleExamples.input,
      expect.anything()
    );
  });
});
