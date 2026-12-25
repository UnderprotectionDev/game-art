import type { RefObject } from "react";

import { here, play } from "./choices";
import {
  court,
  figureAt,
  hasReach,
  HEART,
  isCourt,
  isTable,
  ringOf,
  toward,
  touchCourt,
  turnTo,
} from "./court-state";
import type { Point } from "./route";

interface Window {
  x: number;
  y: number;
  size: number;
}

/** Pixels the pointer travels for the next view. */
const NOTCH = 34;

/** The court answers the pointer: click a figure, or turn the table by hand. */
export function watchCourt(
  root: RefObject<HTMLElement | null>,
  view: RefObject<Window>
) {
  let grip: { x: number; side: number; isMoved: boolean } | null = null;
  let isDone = false;
  const at = (event: MouseEvent): Point | null => {
    const { target, clientX, clientY } = event;
    const { x, y, size } = view.current;
    const isMap =
      here.state === "turns" &&
      target instanceof Element &&
      target.closest(".walk") !== null &&
      target.closest("a, button, .panel") === null;
    return isMap ? [x + clientX / size, y + clientY / size] : null;
  };
  const ring = () => {
    const { size } = view.current;
    return ringOf(
      Math.ceil(innerWidth / size) + 1,
      Math.ceil(innerHeight / size) + 1
    );
  };
  const mark = (name: "data-reach" | "data-held", isOn: boolean) => {
    root.current?.toggleAttribute(name, isOn);
  };
  const press = (event: PointerEvent) => {
    const spot = at(event);
    isDone = false;
    const isFree = spot !== null && figureAt(...spot, ring()) === null;
    if (event.button === 0 && isFree && isTable(...spot)) {
      const side = play.state.facing ?? court.state.view;
      grip = { x: event.clientX, side, isMoved: false };
      if (event.pointerType === "mouse") {
        // No text gets selected on the way.
        event.preventDefault();
      }
    }
  };
  const move = (event: PointerEvent) => {
    if (grip) {
      const steps = Math.round((event.clientX - grip.x) / NOTCH);
      if (steps !== 0 || grip.isMoved) {
        grip.isMoved = true;
        if (play.state.facing === (grip.side + steps + 32) % 8) {
          touchCourt();
        } else {
          turnTo(grip.side + steps);
        }
      }
      mark("data-held", true);
      return;
    }
    if (here.state !== "turns" || event.pointerType !== "mouse") {
      return;
    }
    const spot = at(event);
    const isOn =
      spot !== null &&
      (hasReach() || isTable(...spot) || figureAt(...spot, ring()) !== null);
    if (isOn) {
      mark("data-reach", true);
    }
  };
  const drop = () => {
    isDone = grip?.isMoved === true;
    grip = null;
    mark("data-held", false);
  };
  const click = (event: MouseEvent) => {
    const spot = isDone ? null : at(event);
    isDone = false;
    if (!spot) {
      return;
    }
    const figure = figureAt(...spot, ring());
    if (figure !== null) {
      turnTo(figure);
    } else if (isCourt(...spot)) {
      // He turns to where the visitor pointed.
      turnTo(toward(HEART, spot));
    }
  };
  window.addEventListener("pointerdown", press);
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("pointerup", drop);
  window.addEventListener("pointercancel", drop);
  window.addEventListener("blur", drop);
  window.addEventListener("click", click);
  return () => {
    window.removeEventListener("pointerdown", press);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", drop);
    window.removeEventListener("pointercancel", drop);
    window.removeEventListener("blur", drop);
    window.removeEventListener("click", click);
  };
}
