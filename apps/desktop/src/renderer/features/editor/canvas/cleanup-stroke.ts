import type { CleanupBrushStroke, CleanupPoint } from "@gameartcraft/contracts";

import type { CanvasInteraction } from "../../image-viewer/canvas/grid-canvas";

/** Clip the pointer segment in continuous image coordinates before rounding.
 * Outside segments must not be projected onto the nearest edge.
 */
function clip(
  start: CleanupPoint,
  end: CleanupPoint,
  width: number,
  height: number
): [CleanupPoint, CleanupPoint] | undefined {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  let enter = 0;
  let exit = 1;
  for (const [origin, delta, limit] of [
    [start.x, dx, width],
    [start.y, dy, height],
  ] as const) {
    // The right and bottom edges do not belong to any image pixel.
    const maximum = limit - Number.EPSILON * limit;
    if (delta === 0) {
      if (origin < 0 || origin > maximum) {
        return undefined;
      }
    } else {
      const a = -origin / delta;
      const b = (maximum - origin) / delta;
      enter = Math.max(enter, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
      if (enter > exit) {
        return undefined;
      }
    }
  }
  const pixelAt = (t: number): CleanupPoint => ({
    // Guard only the numerical rounding at a clipped boundary.
    x: Math.max(0, Math.min(width - 1, Math.floor(start.x + dx * t))),
    y: Math.max(0, Math.min(height - 1, Math.floor(start.y + dy * t))),
  });
  return [pixelAt(enter), pixelAt(exit)];
}

function appendPoint(path: CleanupPoint[], point: CleanupPoint) {
  const last = path.at(-1);
  if (last?.x !== point.x || last.y !== point.y) {
    path.push(point);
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
  onStroke: (stroke: CleanupBrushStroke) => void,
  pendingStrokes: (frameVersion: number) => readonly CleanupBrushStroke[],
  onGestureActive: (active: boolean) => void,
  redraw: () => void
): CanvasInteraction {
  let drag:
    | { pointer: number; stroke: CleanupBrushStroke; previous?: CleanupPoint }
    | undefined;
  const cursor = document.createElement("span");
  cursor.className =
    "pointer-events-none absolute z-10 border border-white shadow-[0_0_0_1px_black]";
  cursor.setAttribute("aria-hidden", "true");
  cursor.hidden = true;
  canvas.parentElement?.append(cursor);
  const inside = (point: CleanupPoint) =>
    point.x >= 0 && point.x < width && point.y >= 0 && point.y < height;
  const position = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return null;
    }
    return {
      rect,
      point: {
        x: ((event.clientX - rect.left) * width) / rect.width,
        y: ((event.clientY - rect.top) * height) / rect.height,
      },
    };
  };
  const updateCursor = (event: PointerEvent) => {
    const hit = position(event);
    if (canvas.dataset.interactive !== "true" || !hit || !inside(hit.point)) {
      cursor.hidden = true;
      return;
    }
    const side = drag?.stroke.size ?? size();
    const { rect, point } = hit;
    const left = Math.floor(point.x) - Math.floor(side / 2);
    const top = Math.floor(point.y) - Math.floor(side / 2);
    const x = Math.max(0, left);
    const y = Math.max(0, top);
    cursor.style.left = `${canvas.offsetLeft + (x * rect.width) / width}px`;
    cursor.style.top = `${canvas.offsetTop + (y * rect.height) / height}px`;
    cursor.style.width = `${((Math.min(width, left + side) - x) * rect.width) / width}px`;
    cursor.style.height = `${((Math.min(height, top + side) - y) * rect.height) / height}px`;
    cursor.hidden = false;
  };
  const hideCursor = () => {
    cursor.hidden = true;
  };

  const sample = (event: PointerEvent) => {
    const hit = position(event);
    if (!hit || drag === undefined) {
      return;
    }
    const { point } = hit;
    const previous = drag.previous ?? point;
    drag.previous = point;
    const segment = clip(previous, point, width, height);
    if (segment === undefined) {
      return;
    }
    let path = inside(previous) ? drag.stroke.paths.at(-1) : undefined;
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
    drag = { pointer: event.pointerId, stroke: { size: size(), paths: [] } };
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
  canvas.parentElement?.addEventListener("scroll", hideCursor);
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
      canvas.parentElement?.removeEventListener("scroll", hideCursor);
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
