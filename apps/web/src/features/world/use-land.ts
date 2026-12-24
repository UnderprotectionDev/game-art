import { useEffect } from "react";
import type { RefObject } from "react";

import { here } from "./choices";
import { brush, cornerAt, land, raise } from "./land";

interface Window {
  x: number;
  y: number;
  size: number;
}

/** The corner under the pointer while the lake can be painted. */
export function lakeSpot(event: MouseEvent, { x, y, size }: Window) {
  const { target, clientX, clientY } = event;
  const isMap =
    here.state === "tiles" &&
    target instanceof Element &&
    target.closest(".walk") !== null &&
    target.closest("a, button, .panel") === null;
  return isMap ? cornerAt(x + clientX / size, y + clientY / size) : null;
}

/** Lets the visitor paint land straight onto the lake of the map. */
export function useLand(
  root: RefObject<HTMLElement | null>,
  view: RefObject<Window>
) {
  useEffect(() => {
    /** `true` raises land, `false` sinks it, `null` rests. */
    let isRaising: boolean | null = null;
    const paint = (event: MouseEvent) => {
      const spot = lakeSpot(event, view.current);
      if (spot !== null) {
        isRaising ??= !land.state.erasing && !land.state.corners.has(spot);
        raise(spot, isRaising);
      }
      return spot !== null;
    };
    const press = (event: PointerEvent) => {
      // A finger scrolls the page, so it paints with taps alone.
      if (event.pointerType === "mouse" && event.button === 0 && paint(event)) {
        // No text gets selected on the way.
        event.preventDefault();
      }
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") {
        return;
      }
      if (isRaising !== null) {
        paint(event);
      }
      const { size } = view.current;
      const isOver = lakeSpot(event, view.current) !== null;
      const next: [number, number] | null = isOver
        ? [event.clientX / size, event.clientY / size]
        : null;
      if (next !== null || brush.state !== null) {
        brush.setState(() => next);
      }
      root.current?.toggleAttribute("data-brush", isOver);
    };
    const rest = () => {
      isRaising = null;
    };
    const tap = (event: MouseEvent) => {
      if (event instanceof PointerEvent && event.pointerType !== "mouse") {
        paint(event);
        rest();
      }
    };
    window.addEventListener("pointerdown", press);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("blur", rest);
    window.addEventListener("pointerup", rest);
    window.addEventListener("pointercancel", rest);
    window.addEventListener("click", tap);
    return () => {
      window.removeEventListener("pointerdown", press);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("blur", rest);
      window.removeEventListener("pointerup", rest);
      window.removeEventListener("pointercancel", rest);
      window.removeEventListener("click", tap);
    };
  }, [root, view]);
}
