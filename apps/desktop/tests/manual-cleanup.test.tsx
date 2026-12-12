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
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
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
    rect: vi.fn<() => void>(),
    clip: vi.fn<() => void>(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- jsdom only needs the viewer's drawing methods.
    context as unknown as CanvasRenderingContext2D
  );
  const decodeFailures = new Set<string>();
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
        this.dispatchEvent(
          new Event(decodeFailures.delete(value) ? "error" : "load")
        );
      }
    }
  );
  const frames = new Map<number, FrameRequestCallback>();
  let frameId = 0;
  vi.stubGlobal("requestAnimationFrame", (frameFn: FrameRequestCallback) => {
    frameId += 1;
    frames.set(frameId, frameFn);
    return frameId;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => {
    frames.delete(id);
  });
  const flushFrames = () => {
    const scheduled = [...frames.values()];
    frames.clear();
    act(() => {
      for (const frameFn of scheduled) {
        frameFn(0);
      }
    });
  };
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
    .mockImplementation(
      async ({ strokes }) =>
        await Promise.resolve({
          ...fixture.preview,
          strokeCount: Math.max(0, strokes.length - 1),
        })
    );
  const applyCleanup = vi
    .fn<Client["applyCleanup"]>()
    .mockResolvedValue(fixture.candidate);
  const listCleanupResults = vi
    .fn<Client["listCleanupResults"]>()
    .mockResolvedValue([]);
  const editing = createTanstackQueryUtils({
    previewCleanup,
    undoCleanup,
    applyCleanup,
    listCleanupResults,
  });
  const user = userEvent.setup();
  const queryClient = new QueryClient();
  const rendered = render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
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
    </StrictMode>
  );
  return {
    user,
    previewCleanup,
    listCleanupResults,
    queryClient,
    decodeFailures,
    drawImage: context.drawImage,
    flushFrames,
    unmount: rendered.unmount,
  };
}

async function openCleanup(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("tab", { name: "Cleanup" }));
  await user.click(screen.getByRole("button", { name: "Manual cleanup" }));
}

async function mockCanvas() {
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
  const viewport = canvas.parentElement;
  if (!viewport) {
    throw new Error("Missing canvas viewport");
  }
  vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 20, 10)
  );
  Object.defineProperties(viewport, {
    clientWidth: { value: 20 },
    clientHeight: { value: 10 },
  });
  return canvas;
}

function clickCanvas(canvas: HTMLElement, pointerId = 1, clientX = 2) {
  fireEvent.pointerDown(canvas, { pointerId, button: 0, clientX, clientY: 2 });
  fireEvent.pointerUp(canvas, { pointerId, clientX, clientY: 2 });
}

async function readyUndo() {
  const undo = screen.getByRole("button", { name: "Undo stroke" });
  await waitFor(() => {
    expect(undo.hasAttribute("disabled")).toBeFalsy();
  });
  return undo;
}

async function dragOutside(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("button", { name: "Undo stroke" });
  const eraser = screen.getByRole("button", { name: "Eraser (1 px)" });
  await user.click(eraser);
  const canvas = await mockCanvas();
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
    const { user } = renderEditor();
    await openCleanup(user);
    await dragOutside(user);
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
  });

  it("uses the selected image-pixel eraser size for a complete stroke", async () => {
    const { user } = renderEditor();
    await openCleanup(user);
    const size = await screen.findByRole("spinbutton", {
      name: "Eraser size (px)",
    });
    await user.clear(size);
    await user.type(size, "32");
    const eraser = screen.getByRole("button", { name: "Eraser (32 px)" });
    await user.click(eraser);
    const canvas = await mockCanvas();
    fireEvent.pointerDown(canvas, {
      pointerId: 2,
      button: 0,
      clientX: 2,
      clientY: 2,
    });
    fireEvent.pointerUp(canvas, { pointerId: 2, clientX: 2, clientY: 2 });
    await screen.findByText("1 stroke");
    await readyUndo();
    expect(eraser.getAttribute("aria-pressed")).toBe("true");
  });

  it("retains a new gesture while a prior preview is in flight", async () => {
    const { user, previewCleanup } = renderEditor();
    await openCleanup(user);
    await user.click(
      await screen.findByRole("button", { name: "Eraser (1 px)" })
    );
    const canvas = await mockCanvas();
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
  });

  it.each(["success", "failure"] as const)(
    "coalesces rapid completed strokes after %s of the first request",
    async (outcome) => {
      const { user, previewCleanup } = renderEditor();
      await openCleanup(user);
      await user.click(
        await screen.findByRole("button", { name: "Eraser (1 px)" })
      );
      const canvas = await mockCanvas();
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
    }
  );

  it("keeps the last decoded frame and blocks Apply until a failed decode is retried", async () => {
    const { user, previewCleanup, decodeFailures, flushFrames } =
      renderEditor();
    await openCleanup(user);
    await user.click(
      await screen.findByRole("button", { name: "Eraser (1 px)" })
    );
    const canvas = await mockCanvas();
    const newPng = `${fixture.preview.png}A`;
    decodeFailures.add(newPng);
    previewCleanup.mockResolvedValueOnce({
      ...fixture.preview,
      strokeCount: 1,
      png: newPng,
    });
    clickCanvas(canvas);
    await screen.findByRole("alert");
    flushFrames();
    expect(screen.getByRole("img", { name: "Cleanup draft canvas" })).toBe(
      canvas
    );
    const apply = screen.getByRole("button", { name: "Apply cleanup" });
    expect(apply.hasAttribute("disabled")).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "Retry image preview" })
    );
    await waitFor(() => {
      expect(apply.hasAttribute("disabled")).toBeFalsy();
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("Strict Mode keeps one scheduled canvas frame and processes a pointer gesture once", async () => {
    const { user, drawImage, flushFrames, unmount } = renderEditor();
    await openCleanup(user);
    await user.click(
      await screen.findByRole("button", { name: "Eraser (1 px)" })
    );
    const canvas = await mockCanvas();
    drawImage.mockClear();
    flushFrames();
    expect(drawImage).toHaveBeenCalledOnce();
    clickCanvas(canvas);
    await screen.findByText("1 stroke");
    await readyUndo();
    drawImage.mockClear();
    flushFrames();
    expect(drawImage).toHaveBeenCalledOnce();
    unmount();
    drawImage.mockClear();
    flushFrames();
    expect(drawImage).not.toHaveBeenCalled();
  });

  it("releases obsolete full preview mutations after consecutive edits", async () => {
    const { user, queryClient } = renderEditor();
    await openCleanup(user);
    await user.click(
      await screen.findByRole("button", { name: "Eraser (1 px)" })
    );
    const canvas = await mockCanvas();
    clickCanvas(canvas, 1);
    await screen.findByText("1 stroke");
    await readyUndo();
    clickCanvas(canvas, 2, 12);
    await screen.findByText("2 strokes");
    await readyUndo();
    // Cache lifecycle assertion uses Query's public cache API; obsolete PNGs
    // must not be held after they lose their mutation observer.
    await waitFor(() => {
      const previews = queryClient
        .getMutationCache()
        .getAll()
        .filter((entry) => entry.state.data !== undefined);
      expect(previews).toHaveLength(1);
    });
    const undo = await readyUndo();
    await user.click(undo);
    await screen.findByRole("alert");
    await readyUndo();
    await user.click(undo);
    await screen.findByText("1 stroke");
    await readyUndo();
    await user.click(undo);
    await screen.findByText("0 strokes");
    await waitFor(() => {
      const previews = queryClient
        .getMutationCache()
        .getAll()
        .filter((entry) => entry.state.data !== undefined);
      expect(previews).toHaveLength(1);
    });
  });

  it("loads on demand and retains the draft when changing tools or collapsing", async () => {
    const { user } = renderEditor();
    await user.click(screen.getByRole("tab", { name: "Cleanup" }));
    expect(
      screen.queryByRole("img", { name: "Cleanup draft canvas" })
    ).toBeNull();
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

  it("refuses a gesture over the draft limit and keeps the draft usable", async () => {
    const { user } = renderEditor();
    await openCleanup(user);
    await user.click(
      await screen.findByRole("button", { name: "Eraser (1 px)" })
    );
    const canvas = await mockCanvas();
    clickCanvas(canvas);
    await screen.findByText("1 stroke");
    // One endless drag: alternating samples add a point on every move.
    fireEvent.pointerDown(canvas, {
      pointerId: 7,
      button: 0,
      clientX: 2,
      clientY: 2,
    });
    for (let move = 0; move < 4100; move += 1) {
      fireEvent.pointerMove(canvas, {
        pointerId: 7,
        clientX: move % 2 === 0 ? 12 : 2,
        clientY: 2,
      });
    }
    fireEvent.pointerUp(canvas, { pointerId: 7, clientX: 2, clientY: 2 });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("The last stroke was not added");
    expect(screen.getByText("1 stroke")).toBeTruthy();
    await readyUndo();
  });

  it("offers further cleanup on a saved Candidate", async () => {
    const { user, listCleanupResults } = renderEditor();
    const saved = {
      ...fixture.candidate,
      resultId: "00000000-0000-4000-8000-00000000000a",
      sha256: fixture.preview.sha256,
    };
    listCleanupResults.mockImplementation(
      async ({ resultId }) =>
        await Promise.resolve(
          resultId === fixture.candidate.resultId ? [saved] : []
        )
    );
    await openCleanup(user);
    await user.click(
      await screen.findByRole("button", { name: "Continue cleanup" })
    );
    await waitFor(() => {
      expect(
        listCleanupResults.mock.calls.map(([input]) => input)
      ).toContainEqual({
        projectId: fixture.input.projectId,
        resultId: saved.resultId,
      });
    });
    expect(
      screen.getByRole("region", {
        name: `Continue cleanup — ${saved.resultId}`,
      })
    ).toBeTruthy();
  });
});
