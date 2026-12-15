import type { CleanupClip, CleanupPoint } from "@gameartcraft/contracts";

export interface CleanupSurface {
  rect: DOMRect;
  // Continuous visible image coordinates for clipping the pointer trajectory.
  visible: CleanupClip;
  // Pixels which intersect that visible area. Rust clips even the brush
  // footprint to these bounds, so a wide brush cannot erase hidden pixels.
  pixels: CleanupClip;
}

/** The nearest ancestor that clips the canvas: pixels outside it are hidden
 * from the user and must not be erased. */
export function clippingViewport(canvas: HTMLCanvasElement) {
  let viewport = canvas.parentElement;
  while (
    viewport !== null &&
    getComputedStyle(viewport).overflow === "visible"
  ) {
    viewport = viewport.parentElement;
  }
  return viewport ?? canvas.parentElement;
}

export function visibleCleanupSurface(
  canvas: HTMLCanvasElement,
  width: number,
  height: number
): CleanupSurface | null {
  const rect = canvas.getBoundingClientRect();
  const viewport = clippingViewport(canvas);
  if (!viewport || rect.width === 0 || rect.height === 0) {
    return null;
  }
  const box = viewport.getBoundingClientRect();
  const contentLeft = box.left + viewport.clientLeft;
  const contentTop = box.top + viewport.clientTop;
  const left = Math.max(rect.left, contentLeft, 0);
  const top = Math.max(rect.top, contentTop, 0);
  const right = Math.min(
    rect.right,
    contentLeft + viewport.clientWidth,
    window.innerWidth
  );
  const bottom = Math.min(
    rect.bottom,
    contentTop + viewport.clientHeight,
    window.innerHeight
  );
  if (left >= right || top >= bottom) {
    return null;
  }
  const visible = {
    left: ((left - rect.left) * width) / rect.width,
    top: ((top - rect.top) * height) / rect.height,
    right: ((right - rect.left) * width) / rect.width,
    bottom: ((bottom - rect.top) * height) / rect.height,
  };
  return {
    rect,
    visible,
    pixels: {
      left: Math.max(0, Math.floor(visible.left)),
      top: Math.max(0, Math.floor(visible.top)),
      right: Math.min(width, Math.ceil(visible.right)),
      bottom: Math.min(height, Math.ceil(visible.bottom)),
    },
  };
}

export function sameCleanupSurface(a: CleanupSurface, b: CleanupSurface) {
  // Geometry changes during a capture must never connect a path across a pan,
  // zoom or page resize. The already sampled gesture is retained.
  const sameRect = [
    [a.rect.left, b.rect.left],
    [a.rect.top, b.rect.top],
    [a.rect.width, b.rect.width],
    [a.rect.height, b.rect.height],
  ] as const;
  const sameBounds = [
    [a.visible.left, b.visible.left],
    [a.visible.top, b.visible.top],
    [a.visible.right, b.visible.right],
    [a.visible.bottom, b.visible.bottom],
  ] as const;
  return (
    [...sameRect, ...sameBounds].every(
      ([first, second]) => Math.abs(first - second) < 0.01
    ) &&
    a.pixels.left === b.pixels.left &&
    a.pixels.top === b.pixels.top &&
    a.pixels.right === b.pixels.right &&
    a.pixels.bottom === b.pixels.bottom
  );
}

export function containsPoint(bounds: CleanupClip, point: CleanupPoint) {
  return (
    point.x >= bounds.left &&
    point.x < bounds.right &&
    point.y >= bounds.top &&
    point.y < bounds.bottom
  );
}

export function imagePoint(
  surface: CleanupSurface,
  event: PointerEvent,
  width: number,
  height: number
): CleanupPoint {
  const { rect } = surface;
  return {
    x: ((event.clientX - rect.left) * width) / rect.width,
    y: ((event.clientY - rect.top) * height) / rect.height,
  };
}

/** Clip a segment to the visible surface in continuous image coordinates,
 * then snap its endpoints to the corresponding native pixel cells. */
export function clipCleanupSegment(
  start: CleanupPoint,
  end: CleanupPoint,
  surface: CleanupSurface
): [CleanupPoint, CleanupPoint] | undefined {
  const { visible, pixels } = surface;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  let enter = 0;
  let exit = 1;
  for (const [origin, delta, minimum, limit] of [
    [start.x, dx, visible.left, visible.right],
    [start.y, dy, visible.top, visible.bottom],
  ] as const) {
    const maximum = limit - Number.EPSILON * Math.max(1, limit);
    if (delta === 0) {
      if (origin < minimum || origin > maximum) {
        return undefined;
      }
    } else {
      const a = (minimum - origin) / delta;
      const b = (maximum - origin) / delta;
      enter = Math.max(enter, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
      if (enter > exit) {
        return undefined;
      }
    }
  }
  const pixelAt = (t: number): CleanupPoint => ({
    x: Math.max(
      pixels.left,
      Math.min(pixels.right - 1, Math.floor(start.x + dx * t))
    ),
    y: Math.max(
      pixels.top,
      Math.min(pixels.bottom - 1, Math.floor(start.y + dy * t))
    ),
  });
  return [pixelAt(enter), pixelAt(exit)];
}
