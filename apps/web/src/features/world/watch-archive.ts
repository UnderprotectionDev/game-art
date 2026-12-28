import type { RefObject } from "react";

import {
  archive,
  hold,
  isBurning,
  letGo,
  openAsset,
  showPicture,
  spotAt,
  throwIn,
} from "./archive-state";
import { here } from "./choices";
import type { Point } from "./route";

interface Window {
  x: number;
  y: number;
  size: number;
}

/** Pixels the pointer travels before a press becomes a drag. */
const SLACK = 6;

/** The map of the library answers the pointer: niches, frames and the fire. */
export function watchArchive(
  root: RefObject<HTMLElement | null>,
  view: RefObject<Window>
) {
  let press: Point | null = null;
  let isDragged = false;
  const at = ({ clientX, clientY }: MouseEvent): Point => [
    view.current.x + clientX / view.current.size,
    view.current.y + clientY / view.current.size,
  ];
  const spot = (event: MouseEvent) => {
    const { target } = event;
    const isMap =
      here.state === "library" &&
      target instanceof Element &&
      target.closest(".walk") !== null &&
      target.closest("a, button, .panel") === null;
    return isMap ? spotAt(...at(event), innerWidth / view.current.size) : null;
  };
  const down = (event: PointerEvent) => {
    isDragged = false;
    const found = spot(event);
    // A finger scrolls the page, so only a mouse can carry things.
    if (
      event.pointerType === "mouse" &&
      event.button === 0 &&
      found?.kind === "frame" &&
      !isBurning(performance.now())
    ) {
      event.preventDefault();
      press = [event.clientX, event.clientY];
      if (found.index !== archive.state.picture) {
        showPicture(found.index);
      }
    }
  };
  const move = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") {
      return;
    }
    if (press) {
      const [x, y] = press;
      isDragged ||= Math.hypot(event.clientX - x, event.clientY - y) > SLACK;
      if (isDragged) {
        hold(at(event));
      }
    }
    const found = press === null ? spot(event) : null;
    root.current?.toggleAttribute("data-reach", found !== null);
    root.current?.toggleAttribute("data-held", press !== null && isDragged);
  };
  const up = (event: PointerEvent) => {
    if (press && isDragged) {
      letGo(at(event));
    }
    press = null;
    root.current?.toggleAttribute("data-held", false);
  };
  const cancel = () => {
    const { held } = archive.state;
    if (held) {
      letGo(held);
    }
    press = null;
    root.current?.toggleAttribute("data-held", false);
  };
  const click = (event: MouseEvent) => {
    const found = isDragged ? null : spot(event);
    isDragged = false;
    if (found?.kind === "niche") {
      openAsset(found.index);
    } else if (found?.kind === "hearth") {
      throwIn();
    } else if (
      found?.kind === "frame" &&
      found.index !== archive.state.picture
    ) {
      showPicture(found.index);
    }
  };
  window.addEventListener("pointerdown", down);
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("blur", cancel);
  window.addEventListener("click", click);
  return () => {
    window.removeEventListener("pointerdown", down);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("blur", cancel);
    window.removeEventListener("click", click);
  };
}
