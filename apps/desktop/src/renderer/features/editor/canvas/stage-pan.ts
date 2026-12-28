import type { Store } from "@tanstack/store";

/** The image point at the middle of the pane, as a fraction of its size. Every
 * pane follows it, so Before and After always show the same area. */
export interface StageFocus {
  x: number;
  y: number;
}

export const imageCenter: StageFocus = { x: 0.5, y: 0.5 };

const middleButton = 1;
/** Wheel distance of one zoom step while pinching or holding Ctrl. */
const zoomDistance = 24;

interface StagePanOptions {
  /** One zoom step, false at the limit; the point under the pointer stays
   * under it. */
  onZoom: (direction: 1 | -1) => boolean;
  /** Whether a plain drag moves the image instead of using the tool. */
  dragPans: () => boolean;
}

/** Scrolls one pane over its image. The browser owns the scrolling; the shared
 * focus keeps the same point in view through zoom, tools and Split. */
export function connectStagePan(
  scroller: HTMLElement,
  image: HTMLElement,
  focus: Store<StageFocus>,
  { onZoom, dragPans }: StagePanOptions
) {
  // The position this controller set last, so its own scroll event does not
  // replace the focus with a rounded or clamped one.
  let applied = { left: 0, top: 0 };
  /** The image point a zoom keeps in place on the pane. */
  let anchor: { point: StageFocus; x: number; y: number } | undefined;

  const overflows = () =>
    scroller.scrollWidth > scroller.clientWidth ||
    scroller.scrollHeight > scroller.clientHeight;
  const apply = () => {
    scroller.dataset.overflow = String(overflows());
    if (image.offsetWidth === 0 || image.offsetHeight === 0) {
      return;
    }
    const target = anchor ?? {
      point: focus.get(),
      x: scroller.clientWidth / 2,
      y: scroller.clientHeight / 2,
    };
    scroller.scrollLeft =
      image.offsetLeft + target.point.x * image.offsetWidth - target.x;
    scroller.scrollTop =
      image.offsetTop + target.point.y * image.offsetHeight - target.y;
    applied = { left: scroller.scrollLeft, top: scroller.scrollTop };
    if (anchor !== undefined) {
      anchor = undefined;
      focus.setState(() => centered());
    }
  };
  const pointAt = (x: number, y: number): StageFocus => ({
    x: (scroller.scrollLeft + x - image.offsetLeft) / image.offsetWidth,
    y: (scroller.scrollTop + y - image.offsetTop) / image.offsetHeight,
  });
  /** An axis that fits keeps its focus: it has nothing to scroll. */
  const centered = (): StageFocus => {
    const middle = pointAt(scroller.clientWidth / 2, scroller.clientHeight / 2);
    const current = focus.get();
    return {
      x: scroller.scrollWidth > scroller.clientWidth ? middle.x : current.x,
      y: scroller.scrollHeight > scroller.clientHeight ? middle.y : current.y,
    };
  };
  const scroll = () => {
    if (
      image.offsetWidth === 0 ||
      (Math.abs(scroller.scrollLeft - applied.left) < 1 &&
        Math.abs(scroller.scrollTop - applied.top) < 1)
    ) {
      return;
    }
    applied = { left: scroller.scrollLeft, top: scroller.scrollTop };
    focus.setState(() => centered());
  };

  let distance = 0;
  const wheel = (event: WheelEvent) => {
    if (!event.ctrlKey) {
      return;
    }
    event.preventDefault();
    distance += event.deltaY;
    if (Math.abs(distance) < zoomDistance) {
      return;
    }
    const direction = distance < 0 ? 1 : -1;
    distance = 0;
    const box = scroller.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const point = pointAt(x, y);
    if (onZoom(direction)) {
      anchor = { point, x, y };
    }
  };

  let drag: { pointer: number; x: number; y: number } | undefined;
  const down = (event: PointerEvent) => {
    const pans =
      event.button === middleButton || (event.button === 0 && dragPans());
    if (!pans || !overflows()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    scroller.dataset.panning = "true";
    scroller.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    if (drag?.pointer !== event.pointerId) {
      return;
    }
    scroller.scrollBy(drag.x - event.clientX, drag.y - event.clientY);
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const end = () => {
    drag = undefined;
    delete scroller.dataset.panning;
  };

  const observer = new ResizeObserver(apply);
  observer.observe(scroller);
  observer.observe(image);
  const subscription = focus.subscribe(() => {
    const next = centered();
    const { x, y } = focus.get();
    // This pane reported the change itself.
    if (Math.abs(next.x - x) > 1e-6 || Math.abs(next.y - y) > 1e-6) {
      apply();
    }
  });
  scroller.addEventListener("scroll", scroll, { passive: true });
  scroller.addEventListener("wheel", wheel, { passive: false });
  // Before the tool on the canvas, which would start a stroke or a pick.
  scroller.addEventListener("pointerdown", down, { capture: true });
  scroller.addEventListener("pointermove", move);
  scroller.addEventListener("pointerup", end);
  scroller.addEventListener("pointercancel", end);
  scroller.addEventListener("lostpointercapture", end);
  apply();
  return () => {
    observer.disconnect();
    subscription.unsubscribe();
    scroller.removeEventListener("scroll", scroll);
    scroller.removeEventListener("wheel", wheel);
    scroller.removeEventListener("pointerdown", down, { capture: true });
    scroller.removeEventListener("pointermove", move);
    scroller.removeEventListener("pointerup", end);
    scroller.removeEventListener("pointercancel", end);
    scroller.removeEventListener("lostpointercapture", end);
  };
}
