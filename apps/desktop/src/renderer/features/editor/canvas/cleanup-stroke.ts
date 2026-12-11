import type { CleanupPoint } from "@gameartcraft/contracts";

/** Pointer capture groups a complete drag in native image coordinates.
 * No pixel data is modified here; the core interprets the stroke.
 */
export function connectCleanupStroke(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  onStroke: (points: CleanupPoint[]) => void
) {
  let drag: { pointer: number; points: CleanupPoint[] } | undefined;
  const sample = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0 || drag === undefined) {
      return;
    }
    const point = {
      x: Math.max(
        0,
        Math.min(
          width - 1,
          Math.floor(((event.clientX - rect.left) * width) / rect.width)
        )
      ),
      y: Math.max(
        0,
        Math.min(
          height - 1,
          Math.floor(((event.clientY - rect.top) * height) / rect.height)
        )
      ),
    };
    const last = drag.points.at(-1);
    if (last?.x !== point.x || last.y !== point.y) {
      drag.points.push(point);
    }
  };
  const down = (event: PointerEvent) => {
    if (
      canvas.dataset.interactive !== "true" ||
      event.button !== 0 ||
      drag !== undefined
    ) {
      return;
    }
    drag = { pointer: event.pointerId, points: [] };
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
    const { points } = drag;
    drag = undefined;
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    if (points.length > 0 && canvas.dataset.interactive === "true") {
      onStroke(points);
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
