import type { Store } from "@tanstack/store";

import {
  drawGrid,
  observeDevicePixelRatio,
  wrapPhase,
} from "../../image-viewer/canvas/grid-canvas";
import type {
  AttachCanvasInteraction,
  GridOverlay,
} from "../../image-viewer/canvas/grid-canvas";
import {
  gridIsValid,
  manualGrid,
} from "../../image-viewer/store/grid-settings";
import { loadStraightPixels } from "./pick-color";
import type { StraightPixels } from "./pick-color";

export interface StageSource {
  src: string;
  width: number;
  height: number;
  identity: string;
  frameVersion?: number;
}

/** CSS pixels per image pixel. `actual` is one image pixel per physical
 * display pixel, so it depends on the device scale. */
export interface StagePresentation {
  scale: number | "actual";
  /** The drawn image stands for one this many times larger. */
  magnify?: number;
  smooth: boolean;
  pixelGrid: boolean;
}

export interface StageFrame {
  status: "loading" | "ready" | "error";
  frameVersion?: number;
}

export interface PixelProbe {
  x: number;
  y: number;
  rgba: [number, number, number, number];
}

/** Below this many CSS pixels per image pixel the lines read as texture. */
const minPixelGridCell = 8;
/** Longest magnified backing-store edge; enlarged pixel art is drawn with
 * CSS nearest-neighbour scaling above it. */
const maxRasterEdge = 4096;
const pixelGridColor = "rgba(255, 255, 255, 0.1)";

export function connectStageCanvas(
  canvas: HTMLCanvasElement,
  sourceStore: Store<StageSource>,
  presentation: Store<StagePresentation>,
  frame: Store<StageFrame>,
  options: {
    overlay?: GridOverlay;
    attachInteraction?: AttachCanvasInteraction;
    onFrame?: (frame: StageFrame) => void;
    onProbe?: (probe: PixelProbe | null) => void;
  }
) {
  const { overlay, attachInteraction, onFrame, onProbe } = options;
  const setFrame = (next: StageFrame) => {
    frame.setState(() => next);
    onFrame?.(next);
  };
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    setFrame({ status: "error" });
    return () => {
      /* Canvas context unavailable. */
    };
  }
  let source = sourceStore.get();
  let image: HTMLImageElement | undefined;
  let probePixels: StraightPixels | null | undefined;
  let pointer: { clientX: number; clientY: number } | undefined;
  let cancelLoad: (() => void) | undefined;
  let scheduled: number | undefined;
  let disposed = false;
  let dpr = window.devicePixelRatio;
  const editable = attachInteraction !== undefined;

  const cssScale = () => {
    const { scale, magnify = 1 } = presentation.get();
    return (scale === "actual" ? 1 / dpr : scale) * magnify;
  };
  const draw = () => {
    scheduled = undefined;
    if (disposed || image === undefined) {
      return;
    }
    const { smooth, pixelGrid } = presentation.get();
    const shown = cssScale();
    const deviceScale = shown * dpr;
    const longest = Math.max(source.width, source.height);
    let raster = 1;
    if (presentation.get().scale !== "actual") {
      raster =
        deviceScale <= 1 || smooth
          ? Math.min(deviceScale, maxRasterEdge / longest)
          : Math.max(
              1,
              Math.min(deviceScale, Math.floor(maxRasterEdge / longest))
            );
    }
    const width = Math.max(1, Math.round(source.width * raster));
    const height = Math.max(1, Math.round(source.height * raster));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    canvas.style.width = `${source.width * shown}px`;
    canvas.style.height = `${source.height * shown}px`;
    canvas.style.imageRendering = smooth ? "auto" : "pixelated";
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = smooth;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, width, height);
    if (frame.get().status !== "error") {
      interaction?.draw(ctx, source.frameVersion ?? 0);
    }
    const cell = width / source.width;
    if (pixelGrid && !smooth && shown >= minPixelGridCell && cell >= 2) {
      ctx.beginPath();
      ctx.strokeStyle = pixelGridColor;
      ctx.lineWidth = 1;
      for (let x = 1; x < source.width; x += 1) {
        const at = Math.round(x * cell) + 0.5;
        ctx.moveTo(at, 0);
        ctx.lineTo(at, height);
      }
      for (let y = 1; y < source.height; y += 1) {
        const at = Math.round(y * cell) + 0.5;
        ctx.moveTo(0, at);
        ctx.lineTo(width, at);
      }
      ctx.stroke();
    }
    drawGrid(
      ctx,
      overlay,
      presentation.get().scale === "actual" ? 1 : "stage",
      source,
      width,
      height
    );
  };
  const schedule = () => {
    if (!disposed && scheduled === undefined) {
      scheduled = requestAnimationFrame(draw);
    }
  };
  const interaction = attachInteraction?.(canvas, schedule);

  const imageCoordinates = (position: NonNullable<typeof pointer>) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return null;
    }
    const x = Math.floor(
      ((position.clientX - rect.left) * source.width) / rect.width
    );
    const y = Math.floor(
      ((position.clientY - rect.top) * source.height) / rect.height
    );
    return x >= 0 && y >= 0 && x < source.width && y < source.height
      ? { x, y }
      : null;
  };

  const updateProbe = () => {
    if (
      disposed ||
      onProbe === undefined ||
      pointer === undefined ||
      image === undefined
    ) {
      return;
    }
    const at = imageCoordinates(pointer);
    if (at === null) {
      onProbe(null);
      return;
    }
    if (probePixels === undefined) {
      const requestedImage = image;
      probePixels = null;
      loadStraightPixels(source.src, (pixels) => {
        if (image === requestedImage) {
          probePixels = pixels;
          updateProbe();
        }
      });
    } else if (probePixels !== null) {
      const offset = (at.y * probePixels.width + at.x) * 4;
      const { data } = probePixels;
      onProbe({
        ...at,
        rgba: [
          data[offset] ?? 0,
          data[offset + 1] ?? 0,
          data[offset + 2] ?? 0,
          data[offset + 3] ?? 0,
        ],
      });
    }
  };

  const loadSource = () => {
    cancelLoad?.();
    const next = sourceStore.get();
    const keep =
      editable &&
      image !== undefined &&
      next.identity === source.identity &&
      next.width === source.width &&
      next.height === source.height;
    if (!keep) {
      image = undefined;
    }
    setFrame({
      status: "loading",
      frameVersion: keep ? source.frameVersion : undefined,
    });
    const incoming = new Image();
    const cleanup = () => {
      incoming.removeEventListener("load", onLoad);
      incoming.removeEventListener("error", onError);
    };
    const onError = () => {
      cleanup();
      if (disposed || next !== sourceStore.get()) {
        return;
      }
      setFrame({
        status: "error",
        frameVersion: keep ? source.frameVersion : undefined,
      });
    };
    const onLoad = () => {
      cleanup();
      if (disposed || next !== sourceStore.get()) {
        return;
      }
      if (
        incoming.naturalWidth !== next.width ||
        incoming.naturalHeight !== next.height
      ) {
        onError();
        return;
      }
      source = next;
      image = incoming;
      probePixels = undefined;
      if (scheduled !== undefined) {
        cancelAnimationFrame(scheduled);
      }
      // Paint the exact new frame before it becomes available for edits.
      draw();
      setFrame({
        status: "ready",
        frameVersion: source.frameVersion,
      });
      updateProbe();
    };
    cancelLoad = cleanup;
    incoming.addEventListener("load", onLoad);
    incoming.addEventListener("error", onError);
    incoming.src = next.src;
  };

  let drag:
    | { pointer: number; x: number; y: number; phaseX: number; phaseY: number }
    | undefined;
  const overlayGrid = () => {
    if (overlay === undefined || image === undefined) {
      return null;
    }
    const grid = manualGrid(overlay.store.get());
    return grid !== null && gridIsValid(grid, source.width, source.height)
      ? grid
      : null;
  };
  const pointerDown = (event: PointerEvent) => {
    const grid = overlayGrid();
    if (grid === null) {
      return;
    }
    drag = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      phaseX: grid.phaseX,
      phaseY: grid.phaseY,
    };
    canvas.setPointerCapture(event.pointerId);
  };
  const pointerMove = (event: PointerEvent) => {
    if (onProbe !== undefined) {
      pointer = { clientX: event.clientX, clientY: event.clientY };
      updateProbe();
    }
    const grid = overlayGrid();
    if (
      overlay === undefined ||
      drag?.pointer !== event.pointerId ||
      grid === null
    ) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const phaseX = wrapPhase(
      drag.phaseX +
        Math.round(((event.clientX - drag.x) * source.width * 4) / rect.width) /
          4,
      grid.pitchX
    );
    const phaseY = wrapPhase(
      drag.phaseY +
        Math.round(
          ((event.clientY - drag.y) * source.height * 4) / rect.height
        ) /
          4,
      grid.pitchY
    );
    overlay.store.setState((previous) => ({
      ...previous,
      phaseX: String(phaseX),
      phaseY: String(phaseY),
    }));
  };
  const pointerEnd = () => {
    drag = undefined;
  };
  const pointerLeave = () => {
    pointer = undefined;
    onProbe?.(null);
  };

  const stopObservingScale = observeDevicePixelRatio((scale) => {
    dpr = scale;
    schedule();
  });
  window.addEventListener("resize", schedule);
  const sourceSubscription = sourceStore.subscribe(loadSource);
  const presentationSubscription = presentation.subscribe(schedule);
  const gridSubscription = overlay?.store.subscribe(schedule);
  canvas.addEventListener("contextrestored", schedule);
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerleave", pointerLeave);
  canvas.addEventListener("lostpointercapture", pointerEnd);
  canvas.addEventListener("pointerup", pointerEnd);
  canvas.addEventListener("pointercancel", pointerEnd);
  canvas.width = 1;
  canvas.height = 1;
  loadSource();
  return () => {
    disposed = true;
    interaction?.disconnect();
    if (scheduled !== undefined) {
      cancelAnimationFrame(scheduled);
    }
    cancelLoad?.();
    sourceSubscription.unsubscribe();
    presentationSubscription.unsubscribe();
    gridSubscription?.unsubscribe();
    stopObservingScale();
    window.removeEventListener("resize", schedule);
    canvas.removeEventListener("contextrestored", schedule);
    canvas.removeEventListener("pointerdown", pointerDown);
    canvas.removeEventListener("pointermove", pointerMove);
    canvas.removeEventListener("pointerleave", pointerLeave);
    canvas.removeEventListener("lostpointercapture", pointerEnd);
    canvas.removeEventListener("pointerup", pointerEnd);
    canvas.removeEventListener("pointercancel", pointerEnd);
    if (drag !== undefined && canvas.hasPointerCapture(drag.pointer)) {
      canvas.releasePointerCapture(drag.pointer);
    }
  };
}
