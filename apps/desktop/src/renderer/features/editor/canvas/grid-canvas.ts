import type { PixelGrid } from "@gameartcraft/contracts";
import type { Store } from "@tanstack/store";

import { gridIsValid, manualGrid } from "../store/grid-settings";
import type { GridSettings } from "../store/grid-settings";

interface CanvasSource {
  width: number;
  height: number;
  src: string;
  detectedGrid: PixelGrid | null;
}

function wrap(value: number, pitch: number) {
  return ((value % pitch) + pitch) % pitch;
}

/** A callback-ref attachment owns exactly one coalesced redraw, an image load,
 * its pointer listeners, and its Store subscription. Cleanup is synchronous. */
export function connectGridCanvas(
  canvas: HTMLCanvasElement,
  store: Store<GridSettings>,
  source: CanvasSource
) {
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    return () => {
      /* Canvas context unavailable: no attachment to clean up. */
    };
  }
  const image = new Image();
  const scale = Math.min(
    canvas.width / source.width,
    canvas.height / source.height
  );
  const width = source.width * scale;
  const height = source.height * scale;
  const ox = (canvas.width - width) / 2;
  const oy = (canvas.height - height) / 2;
  let frame: number | undefined;
  let disposed = false;
  let loaded = false;
  let drag:
    | { pointer: number; x: number; y: number; phaseX: number; phaseY: number }
    | undefined;
  const draw = () => {
    frame = undefined;
    if (disposed || !loaded) {
      return;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, ox, oy, width, height);
    const grid = manualGrid(store.get()) ?? source.detectedGrid;
    if (grid === null || !gridIsValid(grid, source.width, source.height)) {
      return;
    }
    ctx.beginPath();
    ctx.strokeStyle = "#ffec88";
    ctx.lineWidth = 0.8;
    if (grid.pitchX * scale >= 2) {
      for (let x = grid.phaseX; x <= source.width; x += grid.pitchX) {
        ctx.moveTo(ox + x * scale, oy);
        ctx.lineTo(ox + x * scale, oy + height);
      }
    }
    if (grid.pitchY * scale >= 2) {
      for (let y = grid.phaseY; y <= source.height; y += grid.pitchY) {
        ctx.moveTo(ox, oy + y * scale);
        ctx.lineTo(ox + width, oy + y * scale);
      }
    }
    ctx.stroke();
  };
  const schedule = () => {
    if (!disposed && frame === undefined) {
      frame = requestAnimationFrame(draw);
    }
  };
  const subscription = store.subscribe(schedule);
  const onLoad = () => {
    loaded = true;
    schedule();
  };
  image.addEventListener("load", onLoad);
  const pointerDown = (event: PointerEvent) => {
    const grid = manualGrid(store.get());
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
    const grid = manualGrid(store.get());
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
        Math.round(
          ((event.clientX - drag.x) * canvas.width * 4) / rect.width / scale
        ) /
          4,
      grid.pitchX
    );
    const phaseY = wrap(
      drag.phaseY +
        Math.round(
          ((event.clientY - drag.y) * canvas.height * 4) / rect.height / scale
        ) /
          4,
      grid.pitchY
    );
    store.setState((previous) => ({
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
  image.src = source.src;
  return () => {
    disposed = true;
    if (frame !== undefined) {
      cancelAnimationFrame(frame);
    }
    image.removeEventListener("load", onLoad);
    subscription.unsubscribe();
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
