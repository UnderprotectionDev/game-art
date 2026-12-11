import type { CleanupPoint, CleanupStroke } from "@gameartcraft/contracts";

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
 * No pixel data is modified here; the core interprets each connected path
 * and undoes all paths from the drag together.
 */
export function connectCleanupStroke(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  onStroke: (stroke: CleanupStroke) => void
) {
  let drag:
    | { pointer: number; stroke: CleanupStroke; previous?: CleanupPoint }
    | undefined;
  const inside = (point: CleanupPoint) =>
    point.x >= 0 && point.x < width && point.y >= 0 && point.y < height;
  const sample = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0 || drag === undefined) {
      return;
    }
    const point = {
      x: ((event.clientX - rect.left) * width) / rect.width,
      y: ((event.clientY - rect.top) * height) / rect.height,
    };
    const previous = drag.previous ?? point;
    drag.previous = point;
    const segment = clip(previous, point, width, height);
    if (segment === undefined) {
      return;
    }
    let path = inside(previous) ? drag.stroke.at(-1) : undefined;
    if (path === undefined) {
      path = [];
      drag.stroke.push(path);
    }
    appendPoint(path, segment[0]);
    appendPoint(path, segment[1]);
  };
  const down = (event: PointerEvent) => {
    if (
      canvas.dataset.interactive !== "true" ||
      event.button !== 0 ||
      drag !== undefined
    ) {
      return;
    }
    drag = { pointer: event.pointerId, stroke: [] };
    canvas.setPointerCapture(event.pointerId);
    sample(event);
  };
  const move = (event: PointerEvent) => {
    if (drag?.pointer === event.pointerId) {
      sample(event);
    }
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
    if (stroke.length > 0 && canvas.dataset.interactive === "true") {
      onStroke(stroke);
    }
  };
  const cancel = (event: PointerEvent) => {
    if (drag?.pointer === event.pointerId) {
      drag = undefined;
    }
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", cancel);
  canvas.addEventListener("lostpointercapture", cancel);
  return () => {
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", cancel);
    canvas.removeEventListener("lostpointercapture", cancel);
    if (drag !== undefined && canvas.hasPointerCapture(drag.pointer)) {
      canvas.releasePointerCapture(drag.pointer);
    }
  };
}
