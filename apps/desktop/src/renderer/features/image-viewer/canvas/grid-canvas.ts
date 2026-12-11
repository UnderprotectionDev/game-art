import type { PixelGrid } from "@gameartcraft/contracts";
import type { Store } from "@tanstack/store";

import { gridIsValid, manualGrid } from "../store/grid-settings";
import type { GridSettings } from "../store/grid-settings";

/** Widest Fit presentation, in CSS pixels. */
const fitMaxCssWidth = 256;
/** Longest magnified backing-store edge; 1:1 is never capped by it. */
const maxRasterEdge = 2048;

export type Zoom = "fit" | 1 | 2 | 4 | 8;
export interface ViewSettings {
  zoom: Zoom;
  status: "loading" | "ready" | "error";
}

interface CanvasSource {
  width: number;
  height: number;
  src: string;
}

export interface CanvasInteraction {
  draw: (context: CanvasRenderingContext2D) => void;
  disconnect: () => void;
}

export type AttachCanvasInteraction = (
  canvas: HTMLCanvasElement,
  redraw: () => void
) => CanvasInteraction;

interface GridOverlay {
  store: Store<GridSettings>;
  detectedGrid: PixelGrid | null;
}

function wrap(value: number, pitch: number) {
  return ((value % pitch) + pitch) % pitch;
}

/** Callback-ref attachment owns the decoded image, device-scale observation,
 * drawing and optional grid interaction. Zoom is display-only Store state. */
export function connectImageCanvas(
  canvas: HTMLCanvasElement,
  view: Store<ViewSettings>,
  source: CanvasSource,
  overlay?: GridOverlay,
  attachInteraction?: AttachCanvasInteraction
) {
  const ctx = canvas.getContext("2d");
  const setStatus = (status: ViewSettings["status"]) => {
    view.setState((previous) => ({ ...previous, status }));
  };
  if (ctx === null) {
    setStatus("error");
    return () => {
      /* Canvas context unavailable. */
    };
  }
  const keepFrame =
    attachInteraction !== undefined && view.get().status === "ready";
  const image = new Image();
  let frame: number | undefined;
  let disposed = false;
  let loaded = false;
  let dpr = window.devicePixelRatio;
  let drag:
    | { pointer: number; x: number; y: number; phaseX: number; phaseY: number }
    | undefined;

  const fitLimit = attachInteraction === undefined ? fitMaxCssWidth : 480;
  const draw = () => {
    frame = undefined;
    if (disposed || !loaded) {
      return;
    }
    const { zoom } = view.get();
    const availableWidth = canvas.parentElement?.clientWidth ?? 0;
    const fitWidth =
      availableWidth > 0 ? Math.min(fitLimit, availableWidth) : fitLimit;
    const shownScale =
      zoom === "fit"
        ? (fitWidth * dpr) / Math.max(source.width, source.height)
        : zoom;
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
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, 0, 0, width, height);
    interaction?.draw(ctx);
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
  };
  const schedule = () => {
    if (!disposed && frame === undefined) {
      frame = requestAnimationFrame(draw);
    }
  };
  const interaction = attachInteraction?.(canvas, schedule);
  const subscription = view.subscribe(schedule);
  const gridSubscription = overlay?.store.subscribe(schedule);
  const onError = () => {
    loaded = false;
    setStatus("error");
  };
  const onLoad = () => {
    if (
      image.naturalWidth !== source.width ||
      image.naturalHeight !== source.height
    ) {
      onError();
      return;
    }
    loaded = true;
    if (attachInteraction !== undefined) {
      // Swap the verified frame before re-enabling the eraser; keep the
      // viewport size/scroll stable while the next PNG decodes.
      if (frame !== undefined) {
        cancelAnimationFrame(frame);
      }
      draw();
    }
    setStatus("ready");
    schedule();
  };
  image.addEventListener("load", onLoad);
  image.addEventListener("error", onError);

  // A display-scale transition can occur without a resize (moving a window
  // between displays). Re-arm the resolution query at the new scale.
  let resolution: MediaQueryList | undefined;
  const watchScale = () => {
    resolution?.removeEventListener("change", watchScale);
    dpr = window.devicePixelRatio;
    resolution = window.matchMedia?.(`(resolution: ${dpr}dppx)`);
    resolution?.addEventListener("change", watchScale);
    schedule();
  };
  const onResize = () => {
    if (dpr !== window.devicePixelRatio) {
      watchScale();
    } else if (view.get().zoom === "fit") {
      schedule();
    }
  };
  watchScale();
  window.addEventListener("resize", onResize);
  const observer =
    typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver(onResize);
  if (canvas.parentElement !== null) {
    observer?.observe(canvas.parentElement);
  }

  const pointerDown = (event: PointerEvent) => {
    if (overlay === undefined || view.get().zoom === 1) {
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
    if (overlay === undefined || view.get().zoom === 1) {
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
    const phaseX = wrap(
      drag.phaseX +
        Math.round(((event.clientX - drag.x) * source.width * 4) / rect.width) /
          4,
      grid.pitchX
    );
    const phaseY = wrap(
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
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("lostpointercapture", pointerEnd);
  canvas.addEventListener("pointerup", pointerEnd);
  canvas.addEventListener("pointercancel", pointerEnd);
  if (!keepFrame) {
    canvas.width = 1;
    canvas.height = 1;
  }
  setStatus("loading");
  image.src = source.src;
  return () => {
    disposed = true;
    interaction?.disconnect();
    if (frame !== undefined) {
      cancelAnimationFrame(frame);
    }
    image.removeEventListener("load", onLoad);
    image.removeEventListener("error", onError);
    subscription.unsubscribe();
    gridSubscription?.unsubscribe();
    resolution?.removeEventListener("change", watchScale);
    window.removeEventListener("resize", onResize);
    observer?.disconnect();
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
