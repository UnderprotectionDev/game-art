// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as pickColor from "../src/renderer/features/editor/canvas/pick-color";
import type { StraightPixels } from "../src/renderer/features/editor/canvas/pick-color";
import { pixelRuns } from "../src/renderer/features/editor/canvas/pixel-outline";
import { StageCanvas } from "../src/renderer/features/editor/ui/workspace/stage-canvas";
import type { StageImage } from "../src/renderer/features/editor/ui/workspace/stage-canvas";

const image: StageImage = {
  role: "After",
  caption: ["C-101", "2×2"],
  canvasLabel: "Candidate preview",
  src: "data:image/png;base64,AAAA",
  width: 2,
  height: 2,
  identity: "candidate-1",
};

function setupCanvas() {
  // jsdom has no Canvas 2D implementation or image decoder. The fakes
  // observe the draw boundary and the frame queue the controller owns.
  const draws = vi.fn<() => void>();
  const context = {
    clearRect: draws,
    drawImage: vi.fn<() => void>(),
    beginPath: vi.fn<() => void>(),
    moveTo: vi.fn<() => void>(),
    lineTo: vi.fn<() => void>(),
    stroke: vi.fn<() => void>(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- jsdom has no 2D context; only the drawing methods the stage controller calls are used.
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
  const frames = new Map<number, FrameRequestCallback>();
  let sequence = 0;
  vi.stubGlobal("requestAnimationFrame", (draw: FrameRequestCallback) => {
    sequence += 1;
    frames.set(sequence, draw);
    return sequence;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => {
    frames.delete(id);
  });
  const flushFrames = () => {
    const pending = [...frames.values()];
    frames.clear();
    for (const draw of pending) {
      draw(0);
    }
  };
  return { draws, drawImage: context.drawImage, frames, flushFrames };
}

function stage(scale: number, frame = image) {
  return (
    <StrictMode>
      <StageCanvas image={frame} scale={scale} />
    </StrictMode>
  );
}

describe("stage canvas", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("opens under Strict Mode with one live draw loop", () => {
    const { draws, frames, flushFrames } = setupCanvas();
    const view = render(stage(4));
    const canvas = screen.getByRole("img", { name: "Candidate preview" });
    expect(canvas.closest(".editor-image")).toHaveProperty(
      "dataset.status",
      "ready"
    );
    // Strict Mode attaches, detaches and reattaches the callback ref; the
    // live connection paints the loaded frame and leaves nothing queued.
    const opened = draws.mock.calls.length;
    expect(frames.size).toBe(0);
    // A second live connection would queue a second frame here.
    view.rerender(stage(8));
    expect(frames.size).toBe(1);
    flushFrames();
    expect(draws).toHaveBeenCalledTimes(opened + 1);
    expect(canvas.style.width).toBe("16px");
  });

  it("closes without leaving a queued frame or a resize listener", () => {
    const { draws, frames } = setupCanvas();
    const view = render(stage(4));
    view.rerender(stage(8));
    view.unmount();
    expect(frames.size).toBe(0);
    draws.mockClear();
    window.dispatchEvent(new Event("resize"));
    expect(frames.size).toBe(0);
    expect(draws).not.toHaveBeenCalled();
  });

  it("repaints the decoded image when the 2D context is restored", () => {
    const { drawImage, flushFrames } = setupCanvas();
    const view = render(stage(4));
    const canvas = screen.getByRole("img", { name: "Candidate preview" });
    drawImage.mockClear();

    canvas.dispatchEvent(new Event("contextrestored"));
    flushFrames();
    expect(drawImage).toHaveBeenCalledExactlyOnceWith(
      expect.any(Image),
      0,
      0,
      8,
      8
    );

    view.unmount();
    drawImage.mockClear();
    canvas.dispatchEvent(new Event("contextrestored"));
    flushFrames();
    expect(drawImage).not.toHaveBeenCalled();
  });

  it("reconnects after close and draws once per interaction", () => {
    const { draws, frames, flushFrames } = setupCanvas();
    render(stage(4)).unmount();
    draws.mockClear();
    const reopened = render(stage(4));
    const canvas = screen.getByRole("img", { name: "Candidate preview" });
    expect(canvas.closest(".editor-image")).toHaveProperty(
      "dataset.status",
      "ready"
    );
    const repainted = draws.mock.calls.length;
    // Two interactions in one frame share a single queued draw.
    reopened.rerender(stage(6));
    window.dispatchEvent(new Event("resize"));
    expect(frames.size).toBe(1);
    flushFrames();
    expect(draws).toHaveBeenCalledTimes(repainted + 1);
    expect(canvas.style.width).toBe("12px");
  });

  it("keeps the shown color until the current frame reports the latest position", () => {
    setupCanvas();
    const pending = new Map<string, (pixels: StraightPixels) => void>();
    vi.spyOn(pickColor, "loadStraightPixels").mockImplementation(
      (src, onLoad) => {
        pending.set(src, onLoad);
      }
    );
    const finish = (frame: StageImage, rgba: number[], offset = 4) => {
      const data = new Uint8ClampedArray(16);
      data.set(rgba, offset);
      const onLoad = pending.get(frame.src);
      if (onLoad === undefined) {
        throw new Error("No pixel decode requested for this frame");
      }
      act(() => {
        onLoad({ width: 2, height: 2, data });
      });
    };
    const superseded = { ...image, src: "data:image/png;base64,BBBB" };
    const current = { ...image, src: "data:image/png;base64,CCCC" };
    const view = render(stage(4));
    const canvas = screen.getByRole("img", { name: "Candidate preview" });
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 8, 8)
    );
    const move = (clientX: number) => {
      act(() => {
        canvas.dispatchEvent(
          new PointerEvent("pointermove", { clientX, clientY: 2 })
        );
      });
    };
    move(6);
    finish(image, [13, 127, 221, 3]);
    expect(screen.queryByText("#0D7FDD · α 3")).not.toBeNull();

    view.rerender(stage(4, superseded));
    view.rerender(stage(4, current));
    finish(superseded, [255, 0, 0, 255]);
    expect(screen.queryByText("#0D7FDD · α 3")).not.toBeNull();

    move(2);
    finish(current, [17, 34, 51, 4], 0);
    expect(screen.queryByText("x 0 · y 0")).not.toBeNull();
    expect(screen.queryByText("#112233 · α 4")).not.toBeNull();
  });
});

describe(pixelRuns, () => {
  it("joins neighbors of a row and never crosses into the next one", () => {
    expect(pixelRuns([1, 2, 3, 4, 5, 9, 11], 4)).toStrictEqual([
      { x: 1, y: 0, length: 3 },
      { x: 0, y: 1, length: 2 },
      { x: 1, y: 2, length: 1 },
      { x: 3, y: 2, length: 1 },
    ]);
  });
});
