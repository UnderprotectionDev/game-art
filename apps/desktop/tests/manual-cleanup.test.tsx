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
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import fixture from "../../../packages/contracts/tests/fixtures/manual-cleanup.json";
import { ManualCleanup } from "../src/renderer/features/editor/ui/manual-cleanup";

type Client = ContractRouterClient<typeof contract>["editing"];

describe("Manual cleanup", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("erases one drag, undoes by keyboard offline and preserves the previous draft on failure", async () => {
    onlineManager.setOnline(false);
    const context = {
      drawImage: vi.fn<() => void>(),
      clearRect: vi.fn<() => void>(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- jsdom only needs the viewer's drawing methods.
      context as unknown as CanvasRenderingContext2D
    );
    vi.stubGlobal(
      "Image",
      class extends EventTarget {
        readonly naturalWidth = 2;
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
      /* no frame */
    });
    const previewCleanup = vi.fn<Client["previewCleanup"]>().mockImplementation(
      async ({ strokes }) =>
        await Promise.resolve({
          ...fixture.preview,
          strokeCount: strokes.length,
        })
    );
    const undoCleanup = vi
      .fn<Client["undoCleanup"]>()
      .mockRejectedValueOnce(new ORPCError("WRITE_FAILED"))
      .mockResolvedValue({ ...fixture.preview, strokeCount: 0 });
    const applyCleanup = vi
      .fn<Client["applyCleanup"]>()
      .mockResolvedValue(fixture.candidate);
    const editing = createTanstackQueryUtils({
      previewCleanup,
      undoCleanup,
      applyCleanup,
      listCleanupResults: vi
        .fn<Client["listCleanupResults"]>()
        .mockResolvedValue([]),
    });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ManualCleanup
          editing={editing}
          projectId={fixture.input.projectId}
          candidate={fixture.candidate}
        />
      </QueryClientProvider>
    );
    await user.click(screen.getByRole("button", { name: "Manual cleanup" }));
    const undo = await screen.findByRole("button", { name: "Undo stroke" });
    const eraser = screen.getByRole("button", { name: "Eraser (1 px)" });
    await user.click(eraser);
    const canvas = await screen.findByRole("img", {
      name: "Cleanup draft canvas",
    });
    Object.defineProperties(canvas, {
      setPointerCapture: { value: vi.fn<() => void>() },
      hasPointerCapture: { value: () => false },
    });
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 20, 10)
    );
    fireEvent.pointerDown(canvas, {
      pointerId: 1,
      button: 0,
      clientX: 2,
      clientY: 2,
    });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 12, clientY: 2 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 12, clientY: 2 });
    await screen.findByText("1 stroke");
    expect(previewCleanup).toHaveBeenLastCalledWith(
      expect.objectContaining({
        strokes: [
          [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
          ],
        ],
      }),
      expect.anything()
    );
    undo.focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("alert");
    expect(screen.getByText("1 stroke")).toBeTruthy();
    undo.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("0 strokes");
    expect(undo.hasAttribute("disabled")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Apply cleanup" })
        .hasAttribute("disabled")
    ).toBeTruthy();
    expect(applyCleanup).not.toHaveBeenCalled();
  });
});
