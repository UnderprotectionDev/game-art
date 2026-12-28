import type { CleanupBrushStroke, CleanupPoint } from "@gameartcraft/contracts";

import type { CanvasInteraction } from "../../image-viewer/canvas/grid-canvas";
import {
  clipCleanupSegment,
  clippingViewport,
  containsPoint,
  imagePoint,
  sameCleanupSurface,
  visibleCleanupSurface,
} from "./cleanup-geometry";
import type { CleanupSurface } from "./cleanup-geometry";

function appendPoint(path: CleanupPoint[], point: CleanupPoint) {
  const last = path.at(-1);
  if (last?.x !== point.x || last.y !== point.y) {
    path.push(point);
  }
}

/** The brush centre whose square covers whole blocks around `cell`. */
function snapToBlock(cell: number, block: number, size: number) {
  const before = Math.floor(size / block / 2);
  return (cell - before) * block + Math.floor(size / 2);
}

/** Joins two pointer samples in whole blocks, the enlarged pixels of a scaled
 * sprite. Diagonal steps start a new path: a line between them would cut the
 * blocks beside it. */
export function appendBlocks(
  paths: CleanupPoint[][],
  [start, end]: readonly [CleanupPoint, CleanupPoint],
  { block, size, joined }: { block: number; size: number; joined: boolean }
) {
  const cell = (point: CleanupPoint) => ({
    x: Math.floor(point.x / block),
    y: Math.floor(point.y / block),
  });
  const from = cell(start);
  const to = cell(end);
  const distance = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
  let path = joined ? paths.at(-1) : undefined;
  for (let step = 0; step <= distance; step += 1) {
    const t = distance === 0 ? 0 : step / distance;
    const point = {
      x: snapToBlock(Math.round(from.x + (to.x - from.x) * t), block, size),
      y: snapToBlock(Math.round(from.y + (to.y - from.y) * t), block, size),
    };
    const last = path?.at(-1);
    if (path === undefined || last === undefined) {
      path = [point];
      paths.push(path);
    } else if (last.x !== point.x && last.y !== point.y) {
      path = [point];
      paths.push(path);
    } else {
      const before = path.at(-2);
      const straight =
        before !== undefined &&
        ((before.x === last.x &&
          last.x === point.x &&
          Math.sign(last.y - before.y) === Math.sign(point.y - last.y)) ||
          (before.y === last.y &&
            last.y === point.y &&
            Math.sign(last.x - before.x) === Math.sign(point.x - last.x)));
      if (straight) {
        path.pop();
      }
      appendPoint(path, point);
    }
  }
}

/** Pointer capture groups a complete drag in native image coordinates.
 * No project pixel data is modified here; the core interprets each connected path
 * and undoes all paths from the drag together.
 */
export function connectCleanupStroke(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  size: () => number,
  /** Side of one sprite pixel in the image; above 1 the brush snaps to it. */
  block: number,
  onStroke: (stroke: CleanupBrushStroke) => void,
  pendingStrokes: (frameVersion: number) => readonly CleanupBrushStroke[],
  onGestureActive: (active: boolean) => void,
  redraw: () => void
): CanvasInteraction {
  let drag:
    | {
        pointer: number;
        stroke: CleanupBrushStroke;
        surface: CleanupSurface;
        previous?: CleanupPoint;
        suspended: boolean;
      }
    | undefined;
  const cursor = document.createElement("span");
  cursor.className =
    "pointer-events-none absolute z-10 border border-white shadow-[0_0_0_1px_black]";
  cursor.setAttribute("aria-hidden", "true");
  cursor.hidden = true;
  canvas.parentElement?.append(cursor);
  const scroller = clippingViewport(canvas);
  const position = (event: PointerEvent) => {
    const surface = visibleCleanupSurface(canvas, width, height);
    return surface
      ? { surface, point: imagePoint(surface, event, width, height) }
      : null;
  };
  const updateCursor = (event: PointerEvent) => {
    const hit = position(event);
    if (
      canvas.dataset.interactive !== "true" ||
      drag?.suspended === true ||
      !hit ||
      !containsPoint(hit.surface.visible, hit.point)
    ) {
      cursor.hidden = true;
      return;
    }
    const side = drag?.stroke.size ?? size();
    const { surface, point } = hit;
    const { rect, pixels } = surface;
    const snap = (at: number) =>
      snapToBlock(Math.floor(at / block), block, side) - Math.floor(side / 2);
    const left = snap(point.x);
    const top = snap(point.y);
    const x = Math.max(pixels.left, left);
    const y = Math.max(pixels.top, top);
    cursor.style.left = `${canvas.offsetLeft + (x * rect.width) / width}px`;
    cursor.style.top = `${canvas.offsetTop + (y * rect.height) / height}px`;
    cursor.style.width = `${((Math.min(pixels.right, left + side) - x) * rect.width) / width}px`;
    cursor.style.height = `${((Math.min(pixels.bottom, top + side) - y) * rect.height) / height}px`;
    cursor.hidden = false;
  };
  const hideCursor = () => {
    cursor.hidden = true;
  };

  const sample = (event: PointerEvent) => {
    const hit = position(event);
    if (drag === undefined || drag.suspended) {
      return;
    }
    if (!hit || !sameCleanupSurface(drag.surface, hit.surface)) {
      drag.suspended = true;
      return;
    }
    const { point } = hit;
    const previous = drag.previous ?? point;
    drag.previous = point;
    const segment = clipCleanupSegment(previous, point, drag.surface);
    if (segment === undefined) {
      return;
    }
    const joined = containsPoint(drag.surface.visible, previous);
    if (block > 1) {
      const { paths, size: side } = drag.stroke;
      appendBlocks(paths, segment, { block, size: side, joined });
      redraw();
      return;
    }
    let path = joined ? drag.stroke.paths.at(-1) : undefined;
    if (path === undefined) {
      path = [];
      drag.stroke.paths.push(path);
    }
    appendPoint(path, segment[0]);
    appendPoint(path, segment[1]);
    redraw();
  };
  const down = (event: PointerEvent) => {
    if (
      canvas.dataset.interactive !== "true" ||
      event.button !== 0 ||
      drag !== undefined
    ) {
      return;
    }
    const hit = position(event);
    if (!hit || !containsPoint(hit.surface.visible, hit.point)) {
      return;
    }
    // A block that is partly in view is erased whole.
    const { pixels } = hit.surface;
    const bounds = {
      left: Math.floor(pixels.left / block) * block,
      top: Math.floor(pixels.top / block) * block,
      right: Math.min(width, Math.ceil(pixels.right / block) * block),
      bottom: Math.min(height, Math.ceil(pixels.bottom / block) * block),
    };
    const clipped =
      bounds.left !== 0 ||
      bounds.top !== 0 ||
      bounds.right !== width ||
      bounds.bottom !== height;
    drag = {
      pointer: event.pointerId,
      surface: hit.surface,
      suspended: false,
      stroke: { size: size(), paths: [], ...(clipped ? { clip: bounds } : {}) },
    };
    canvas.setPointerCapture(event.pointerId);
    onGestureActive(true);
    sample(event);
    updateCursor(event);
  };
  const move = (event: PointerEvent) => {
    if (drag?.pointer === event.pointerId) {
      sample(event);
    }
    updateCursor(event);
  };
  const up = (event: PointerEvent) => {
    if (drag?.pointer !== event.pointerId) {
      return;
    }
    sample(event);
    const { stroke } = drag;
    drag = undefined;
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    hideCursor();
    // A valid gesture is committed once even if a newer frame or a failed
    // preceding request arrived during it. Only pointer cancellation drops it.
    if (stroke.paths.length > 0) {
      onStroke(stroke);
    }
    onGestureActive(false);
    redraw();
  };
  const cancel = (event: PointerEvent) => {
    if (drag?.pointer === event.pointerId) {
      drag = undefined;
      onGestureActive(false);
      redraw();
    }
    hideCursor();
  };
  const lostCapture = (event: PointerEvent) => {
    // A lost-capture notification from a previous gesture must not cancel
    // a new capture of the same mouse pointer.
    if (!canvas.hasPointerCapture(event.pointerId)) {
      cancel(event);
    }
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", cancel);
  canvas.addEventListener("lostpointercapture", lostCapture);
  canvas.addEventListener("pointerleave", hideCursor);
  scroller?.addEventListener("scroll", hideCursor);
  return {
    // Gesture feedback only: the display canvas is not project data. Rust
    // rasterizes the exact stroke and supplies the verified PNG at completion.
    draw(ctx, frameVersion) {
      const pending = pendingStrokes(frameVersion);
      const strokes = drag ? [...pending, drag.stroke] : pending;
      if (strokes.length === 0) {
        return;
      }
      ctx.save();
      ctx.scale(canvas.width / width, canvas.height / height);
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "#000";
      for (const stroke of strokes) {
        ctx.save();
        if (stroke.clip) {
          const { left, top, right, bottom } = stroke.clip;
          ctx.beginPath();
          ctx.rect(left, top, right - left, bottom - top);
          ctx.clip();
        }
        const half = Math.floor(stroke.size / 2);
        const side = stroke.size;
        for (const path of stroke.paths) {
          let previous: CleanupPoint | undefined;
          for (const point of path) {
            const left = point.x - half;
            const top = point.y - half;
            ctx.fillRect(left, top, side, side);
            if (previous) {
              // Sweep the square between samples for continuous feedback.
              // The core will snap its exact raster to image pixels.
              const oldLeft = previous.x - half;
              const oldTop = previous.y - half;
              const sameDirection =
                (point.x - previous.x) * (point.y - previous.y) >= 0;
              const a = sameDirection ? side : 0;
              const b = side - a;
              ctx.beginPath();
              ctx.moveTo(oldLeft + a, oldTop);
              ctx.lineTo(left + a, top);
              ctx.lineTo(left + b, top + side);
              ctx.lineTo(oldLeft + b, oldTop + side);
              ctx.closePath();
              ctx.fill();
            }
            previous = point;
          }
        }
        ctx.restore();
      }
      ctx.restore();
    },
    disconnect() {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", cancel);
      canvas.removeEventListener("lostpointercapture", lostCapture);
      canvas.removeEventListener("pointerleave", hideCursor);
      scroller?.removeEventListener("scroll", hideCursor);
      cursor.remove();
      if (drag !== undefined) {
        if (canvas.hasPointerCapture(drag.pointer)) {
          canvas.releasePointerCapture(drag.pointer);
        }
        onGestureActive(false);
      }
    },
  };
}
