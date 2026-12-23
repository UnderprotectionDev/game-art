// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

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
  // Each stage paint clears the visible canvas once; the probe's scratch
  // canvas only copies the decoded image.
  const draws = vi.fn<() => void>();
  const context = {
    clearRect: draws,
    drawImage: vi.fn<() => void>(),
    getImageData: () => ({
      width: 2,
      height: 2,
      data: new Uint8ClampedArray(16),
    }),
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

function stage(scale: number) {
  return (
    <StrictMode>
      <StageCanvas image={image} scale={scale} />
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
});
