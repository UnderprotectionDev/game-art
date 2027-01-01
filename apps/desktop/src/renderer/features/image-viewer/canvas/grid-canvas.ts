import type { PixelGrid } from "@gameartcraft/contracts";
import type { Store } from "@tanstack/store";

import { gridIsValid, manualGrid } from "../store/grid-settings";
import type { GridSettings } from "../store/grid-settings";

/** Widest Fit presentation, in CSS pixels. */
const fitMaxCssWidth = 256;
/** Longest magnified backing-store edge; 1:1 is never capped by it. */
const maxRasterEdge = 2048;

export type Zoom = "fit" | number;
export interface ViewSettings {
  zoom: Zoom;
  status: "loading" | "ready" | "error";
  hasFrame?: boolean;
  frameVersion?: number;
}

export interface CanvasSource {
  width: number;
  height: number;
  src: string;
  identity: string;
  frameVersion?: number;
}

/** Fit and viewport bound, in CSS pixels, for a canvas that accepts edits. */
export const editableMaxCssSize = 480;

export interface CanvasInteraction {
  draw: (context: CanvasRenderingContext2D, frameVersion: number) => void;
  disconnect: () => void;
}

export type AttachCanvasInteraction = (
  canvas: HTMLCanvasElement,
  redraw: () => void
) => CanvasInteraction;

export interface GridOverlay {
  store: Store<GridSettings>;
  detectedGrid: PixelGrid | null;
}

export function wrapPhase(value: number, pitch: number) {
  return ((value % pitch) + pitch) % pitch;
}

/** Moving between displays can change DPR without resizing the window. */
export function observeDevicePixelRatio(onChange: (dpr: number) => void) {
  let dpr = window.devicePixelRatio;
  let resolution = window.matchMedia?.(`(resolution: ${dpr}dppx)`);
  const update = () => {
    if (dpr === window.devicePixelRatio) {
      return;
    }
    resolution?.removeEventListener("change", update);
    dpr = window.devicePixelRatio;
    resolution = window.matchMedia?.(`(resolution: ${dpr}dppx)`);
    resolution?.addEventListener("change", update);
    onChange(dpr);
  };
  resolution?.addEventListener("change", update);
  window.addEventListener("resize", update);
  return () => {
    resolution?.removeEventListener("change", update);
    window.removeEventListener("resize", update);
  };
}

export function drawGrid(
  ctx: CanvasRenderingContext2D,
  overlay: GridOverlay | undefined,
  zoom: Zoom | "stage",
  source: CanvasSource,
  width: number,
  height: number
) {
  // Actual Size must show the image itself, not pixels painted by the grid.
  if (overlay === undefined || zoom === 1) {
    return;
  }
  const grid = manualGrid(overlay.store.get()) ?? overlay.detectedGrid;
  if (grid === null || !gridIsValid(grid, source.width, source.height)) {
    return;
  }
  const scaleX = width / source.width;
  const scaleY = height / source.height;
  ctx.save();
  // Dense lines would hide the art under them.
  const spacing = Math.min(grid.pitchX * scaleX, grid.pitchY * scaleY);
  ctx.globalAlpha = Math.min(1, Math.max(0.2, spacing / 24));
  ctx.beginPath();
  ctx.strokeStyle = "#ffec88";
  ctx.lineWidth = 0.8;
  if (grid.pitchX * scaleX >= 2) {
    for (let x = grid.phaseX; x <= source.width; x += grid.pitchX) {
      ctx.moveTo(x * scaleX, 0);
      ctx.lineTo(x * scaleX, height);
    }
  }
  if (grid.pitchY * scaleY >= 2) {
    for (let y = grid.phaseY; y <= source.height; y += grid.pitchY) {
      ctx.moveTo(0, y * scaleY);
      ctx.lineTo(width, y * scaleY);
    }
  }
  ctx.stroke();
  ctx.restore();
}

/** Callback-ref attachment owns the decoded image, device-scale observation,
 * drawing and optional grid interaction. Zoom is display-only Store state. */
export function connectImageCanvas(
  canvas: HTMLCanvasElement,
  view: Store<ViewSettings>,
  sourceStore: Store<CanvasSource>,
  overlay?: GridOverlay,
  attachInteraction?: AttachCanvasInteraction,
  fitMaxWidth = fitMaxCssWidth,
  smooth = false,
  viewport = canvas.parentElement
) {
  const ctx = canvas.getContext("2d");
  const setStatus = (
    status: ViewSettings["status"],
    hasFrame = false,
    frameVersion?: number
  ) => {
    view.setState((previous) => ({
      ...previous,
      status,
      hasFrame,
      frameVersion,
    }));
  };
  if (ctx === null) {
    setStatus("error");
    return () => {
      /* Canvas context unavailable. */
    };
  }
  let source = sourceStore.get();
  let image: HTMLImageElement | undefined;
  let cancelLoad: (() => void) | undefined;
  let frame: number | undefined;
  let disposed = false;
  let dpr = window.devicePixelRatio;
  let drag:
    | { pointer: number; x: number; y: number; phaseX: number; phaseY: number }
    | undefined;

  const editable = attachInteraction !== undefined;
  const fitLimit = editable ? editableMaxCssSize : fitMaxWidth;
  const draw = () => {
    frame = undefined;
    if (disposed || image === undefined) {
      return;
    }
    const { zoom, status } = view.get();
    const availableWidth = viewport?.clientWidth ?? 0;
    const raw =
      Math.min(
        fitLimit / Math.max(source.width, source.height),
        availableWidth > 0 ? availableWidth / source.width : Infinity
      ) * dpr;
    // A CSS width computed from an integer device-pixel fit can round back
    // to just under that integer at a fractional DPR.
    const whole = Math.floor(raw + raw * Number.EPSILON);
    const fit = !smooth && whole >= 1 ? whole : raw;
    const shownScale = zoom === "fit" ? fit : zoom;
    // Enlarge the presentation without allocating a huge magnified raster.
    // At 1:1 the backing store always matches the decoded, unscaled image.
    const scale =
      zoom === "fit"
        ? shownScale
        : Math.min(
            zoom,
            Math.max(
              1,
              Math.floor(maxRasterEdge / Math.max(source.width, source.height))
            )
          );
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    canvas.style.width = `${(source.width * shownScale) / dpr}px`;
    canvas.style.height = `${(source.height * shownScale) / dpr}px`;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = smooth;
    ctx.drawImage(image, 0, 0, width, height);
    // A decode failure must show the intact last decoded result, not a
    // transient overlay that suggests the failed frame was displayed.
    if (status !== "error") {
      interaction?.draw(ctx, source.frameVersion ?? 0);
    }
    drawGrid(ctx, overlay, zoom, source, width, height);
  };
  const schedule = () => {
    if (!disposed && frame === undefined) {
      frame = requestAnimationFrame(draw);
    }
  };
  const interaction = attachInteraction?.(canvas, schedule);
  const subscription = view.subscribe(schedule);
  const gridSubscription = overlay?.store.subscribe(schedule);
  // Frame replacement is independent of the callback-ref attachment. A new
  // verified PNG must not tear down the gesture listener or pointer capture.
  // Only the most recent decode can become the displayed image.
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
    setStatus("loading", keep, keep ? source.frameVersion : undefined);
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
      if (!keep) {
        image = undefined;
      }
      setStatus("error", keep, keep ? source.frameVersion : undefined);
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
      if (editable) {
        // Paint the exact new frame before it becomes available for Apply.
        if (frame !== undefined) {
          cancelAnimationFrame(frame);
        }
        draw();
      }
      setStatus("ready", true, source.frameVersion);
      schedule();
    };
    cancelLoad = cleanup;
    incoming.addEventListener("load", onLoad);
    incoming.addEventListener("error", onError);
    incoming.src = next.src;
  };
  const sourceSubscription = sourceStore.subscribe(loadSource);

  const stopObservingScale = observeDevicePixelRatio((scale) => {
    dpr = scale;
    schedule();
  });
  const onResize = () => {
    if (view.get().zoom === "fit") {
      schedule();
    }
  };
  // A resized window can drop what a still canvas showed, at any zoom.
  window.addEventListener("resize", schedule);
  const observer =
    typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver(onResize);
  if (viewport !== null) {
    observer?.observe(viewport);
  }

  const pointerDown = (event: PointerEvent) => {
    if (overlay === undefined || view.get().zoom === 1 || image === undefined) {
      return;
    }
    const grid = manualGrid(overlay.store.get());
    if (grid === null || !gridIsValid(grid, source.width, source.height)) {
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
    if (overlay === undefined || view.get().zoom === 1 || image === undefined) {
      return;
    }
    const grid = manualGrid(overlay.store.get());
    if (
      drag === undefined ||
      drag.pointer !== event.pointerId ||
      grid === null ||
      !gridIsValid(grid, source.width, source.height)
    ) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return;
    }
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
  canvas.addEventListener("contextrestored", schedule);
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("lostpointercapture", pointerEnd);
  canvas.addEventListener("pointerup", pointerEnd);
  canvas.addEventListener("pointercancel", pointerEnd);
  canvas.width = 1;
  canvas.height = 1;
  loadSource();
  return () => {
    disposed = true;
    interaction?.disconnect();
    if (frame !== undefined) {
      cancelAnimationFrame(frame);
    }
    cancelLoad?.();
    sourceSubscription.unsubscribe();
    subscription.unsubscribe();
    gridSubscription?.unsubscribe();
    stopObservingScale();
    window.removeEventListener("resize", schedule);
    observer?.disconnect();
    canvas.removeEventListener("contextrestored", schedule);
    canvas.removeEventListener("pointerdown", pointerDown);
    canvas.removeEventListener("pointermove", pointerMove);
    canvas.removeEventListener("lostpointercapture", pointerEnd);
    canvas.removeEventListener("pointerup", pointerEnd);
    canvas.removeEventListener("pointercancel", pointerEnd);
    if (drag !== undefined && canvas.hasPointerCapture(drag.pointer)) {
      canvas.releasePointerCapture(drag.pointer);
    }
  };
}
