// @vitest-environment jsdom
import type { contract } from "@gameartcraft/contracts";
import { TabsList, TabsTrigger } from "@gameartcraft/ui/components/tabs";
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
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import fixture from "../../../packages/contracts/tests/fixtures/manual-cleanup.json";
import {
  EditorToolPanel,
  EditorToolTabs,
} from "../src/renderer/features/editor/ui/editor-tool-tabs";
import { ManualCleanup } from "../src/renderer/features/editor/ui/manual-cleanup";

type Client = ContractRouterClient<typeof contract>["editing"];

function renderEditor() {
  onlineManager.setOnline(false);
  const context = {
    drawImage: vi.fn<() => void>(),
    clearRect: vi.fn<() => void>(),
    save: vi.fn<() => void>(),
    restore: vi.fn<() => void>(),
    scale: vi.fn<() => void>(),
    fillRect: vi.fn<() => void>(),
    beginPath: vi.fn<() => void>(),
    moveTo: vi.fn<() => void>(),
    lineTo: vi.fn<() => void>(),
    closePath: vi.fn<() => void>(),
    fill: vi.fn<() => void>(),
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
      <EditorToolTabs defaultValue="other">
        <TabsList>
          <TabsTrigger value="other">Other tool</TabsTrigger>
          <TabsTrigger value="cleanup">Cleanup</TabsTrigger>
        </TabsList>
        <EditorToolPanel value="other">Another tool</EditorToolPanel>
        <EditorToolPanel value="cleanup">
          <ManualCleanup
            editing={editing}
            projectId={fixture.input.projectId}
            candidate={fixture.candidate}
          />
        </EditorToolPanel>
      </EditorToolTabs>
    </QueryClientProvider>
  );
  return { user, previewCleanup, applyCleanup };
}

async function openCleanup(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("tab", { name: "Cleanup" }));
  await user.click(screen.getByRole("button", { name: "Manual cleanup" }));
}

async function dragOutside(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("button", { name: "Undo stroke" });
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
  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 2, clientY: -5 });
  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 12, clientY: -5 });
  fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 12, clientY: 2 });
  await screen.findByText("1 stroke");
  await waitFor(() => {
    expect(
      screen
        .getByRole("button", { name: "Undo stroke" })
        .hasAttribute("disabled")
    ).toBeFalsy();
  });
}

describe("Manual cleanup", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("clips a drag, undoes by keyboard offline, and keeps the previous draft on failure", async () => {
    const { user, previewCleanup, applyCleanup } = renderEditor();
    await openCleanup(user);
    await dragOutside(user);
    expect(previewCleanup).toHaveBeenLastCalledWith(
      expect.objectContaining({
        strokes: [{ size: 1, paths: [[{ x: 0, y: 0 }], [{ x: 1, y: 0 }]] }],
      }),
      expect.anything()
    );
    const reopenedUndo = screen.getByRole("button", { name: "Undo stroke" });
    reopenedUndo.focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("alert");
    expect(screen.getByText("1 stroke")).toBeTruthy();
    reopenedUndo.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("0 strokes");
    expect(reopenedUndo.hasAttribute("disabled")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Apply cleanup" })
        .hasAttribute("disabled")
    ).toBeTruthy();
    expect(applyCleanup).not.toHaveBeenCalled();
  });

  it("uses the selected image-pixel eraser size for a complete stroke", async () => {
    const { user, previewCleanup } = renderEditor();
    await openCleanup(user);
    const size = await screen.findByRole("spinbutton", {
      name: "Eraser size (px)",
    });
    await user.clear(size);
    await user.type(size, "32");
    const eraser = screen.getByRole("button", { name: /Eraser/u });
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
      pointerId: 2,
      button: 0,
      clientX: 2,
      clientY: 2,
    });
    fireEvent.pointerUp(canvas, { pointerId: 2, clientX: 2, clientY: 2 });
    await screen.findByText("1 stroke");
    expect(previewCleanup).toHaveBeenLastCalledWith(
      expect.objectContaining({
        strokes: [{ size: 32, paths: [[{ x: 0, y: 0 }]] }],
      }),
      expect.anything()
    );
  });

  it("retains a new gesture while a prior preview is in flight", async () => {
    const { user, previewCleanup } = renderEditor();
    await openCleanup(user);
    await user.click(
      await screen.findByRole("button", { name: "Eraser (1 px)" })
    );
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
    const first = Promise.withResolvers<typeof fixture.preview>();
    previewCleanup.mockReturnValueOnce(first.promise);
    fireEvent.pointerDown(canvas, {
      pointerId: 1,
      button: 0,
      clientX: 2,
      clientY: 2,
    });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 2, clientY: 2 });
    await screen.findByText("Updating cleanup preview…");
    fireEvent.pointerDown(canvas, {
      pointerId: 2,
      button: 0,
      clientX: 12,
      clientY: 2,
    });
    first.resolve({
      ...fixture.preview,
      strokeCount: 1,
      png: `${fixture.preview.png}A`,
    });
    // The first verified frame arrives midway through the next drag.
    await waitFor(() => {
      expect(screen.queryByText("Updating cleanup preview…")).toBeNull();
    });
    fireEvent.pointerUp(canvas, { pointerId: 2, clientX: 12, clientY: 2 });
    await screen.findByText("2 strokes");
    await waitFor(() => {
      expect(
        screen
          .getByRole("button", { name: "Undo stroke" })
          .hasAttribute("disabled")
      ).toBeFalsy();
    });
    expect(previewCleanup).toHaveBeenLastCalledWith(
      expect.objectContaining({
        strokes: [
          { size: 1, paths: [[{ x: 0, y: 0 }]] },
          { size: 1, paths: [[{ x: 1, y: 0 }]] },
        ],
      }),
      expect.anything()
    );
  });

  it.each(["success", "failure"] as const)(
    "coalesces rapid completed strokes after %s of the first request",
    async (outcome) => {
      const { user, previewCleanup } = renderEditor();
      await openCleanup(user);
      await user.click(
        await screen.findByRole("button", { name: "Eraser (1 px)" })
      );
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
      const first = Promise.withResolvers<typeof fixture.preview>();
      previewCleanup.mockReturnValueOnce(first.promise);
      const click = (pointerId: number, clientX: number) => {
        fireEvent.pointerDown(canvas, {
          pointerId,
          button: 0,
          clientX,
          clientY: 2,
        });
        fireEvent.pointerUp(canvas, { pointerId, clientX, clientY: 2 });
      };
      click(1, 2);
      await screen.findByText("Updating cleanup preview…");
      click(2, 12);
      click(3, 2);
      await screen.findByText("3 strokes");
      // Only the initial read and first prefix are in flight.
      expect(previewCleanup).toHaveBeenCalledTimes(2);
      expect(
        screen
          .getByRole("button", { name: "Apply cleanup" })
          .hasAttribute("disabled")
      ).toBeTruthy();
      if (outcome === "failure") {
        first.reject(new ORPCError("WRITE_FAILED"));
        await screen.findByText(
          "3 unverified strokes retained. The last verified result is shown."
        );
        await user.click(
          screen.getByRole("button", { name: "Retry cleanup preview" })
        );
      } else {
        first.resolve({ ...fixture.preview, strokeCount: 1 });
      }
      await waitFor(() => {
        expect(
          screen
            .getByRole("button", { name: "Undo stroke" })
            .hasAttribute("disabled")
        ).toBeFalsy();
      });
      expect(previewCleanup).toHaveBeenCalledTimes(3);
      expect(previewCleanup).toHaveBeenLastCalledWith(
        expect.objectContaining({
          strokes: [
            { size: 1, paths: [[{ x: 0, y: 0 }]] },
            { size: 1, paths: [[{ x: 1, y: 0 }]] },
            { size: 1, paths: [[{ x: 0, y: 0 }]] },
          ],
        }),
        expect.anything()
      );
    }
  );

  it("loads on demand and retains the draft when changing tools or collapsing", async () => {
    const { user, previewCleanup } = renderEditor();
    await user.click(screen.getByRole("tab", { name: "Cleanup" }));
    expect(previewCleanup).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Manual cleanup" }));
    await dragOutside(user);
    await user.click(screen.getByRole("tab", { name: "Other tool" }));
    expect(screen.queryByRole("button", { name: "Undo stroke" })).toBeNull();
    await user.click(screen.getByRole("tab", { name: "Cleanup" }));
    expect(
      screen
        .getByRole("button", { name: "Undo stroke" })
        .hasAttribute("disabled")
    ).toBeFalsy();
    // Collapsing the current tool is not an implicit discard of the draft.
    await user.click(screen.getByRole("button", { name: "Manual cleanup" }));
    expect(screen.queryByRole("button", { name: "Undo stroke" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Manual cleanup" }));
    await screen.findByText("1 stroke");
    const reopenedUndo = screen.getByRole("button", { name: "Undo stroke" });
    expect(reopenedUndo.hasAttribute("disabled")).toBeFalsy();
  });
});
