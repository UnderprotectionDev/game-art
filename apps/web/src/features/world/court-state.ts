import { change } from "./choices";
import type { Point } from "./route";
import { createState } from "./state";

/** Middle of the sun court, where the eight rays meet. */
export const HEART: Point = [276, 2998];
/** Views round the wizard, clockwise on the ground from the south. */
export const SIDES = 8;
/** Their names on the character card, which are also columns of `hero.webp`. */
export const VIEWS = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"];
/** The view that comes back with the staff in the wrong hand. */
export const WRONG = 5;
/** Share of a wide screen above the wizard; the ring is built around it. */
const RISE = 0.62;
/** CSS pixels the panel and its margin take from the right of a wide screen. */
const PANEL = 490;
/** The same from the bottom of a phone, and what the title takes at the top. */
const SHEET = 300;
const TITLE = 50;
/** Art pixels a figure reaches above and its plinth below the ring. */
const TALL = 72;
const DEEP = 29;
/** Half the width of a figure with its staff. */
const HALF = 30;

export interface Ring {
  x: number;
  y: number;
}

/** What the scene tells the panel: both always show the same view. */
export const court = createState({
  /** View the sun hand points to. */
  view: 0,
  /** The twister still hides what the visitor asked for. */
  isDrawing: false,
});

export const isNarrow = () => innerWidth < 900;

/** Radii of the ring that still show every figure on a screen of this size. */
export function ringOf(width: number, height: number): Ring {
  const size = innerWidth / Math.max(1, width - 1);
  if (isNarrow()) {
    const free = height - SHEET / size - TITLE - TALL - DEEP;
    return {
      x: Math.round(Math.min(150, width / 2 - HALF - 1)),
      y: Math.round(Math.min(86, Math.max(44, free / 2))),
    };
  }
  const middle = height * RISE - 2;
  return {
    x: Math.round(Math.min(150, (width - PANEL / size - 6) / 2 - HALF)),
    y: Math.round(Math.min(86, middle - TALL - 20, height - middle - DEEP - 1)),
  };
}

/** Where one view stands, with its feet on the plinth. */
export function placeOf(view: number, ring: Ring): Point {
  const angle = Math.PI / 2 - (view * Math.PI) / 4;
  return [
    Math.round(HEART[0] + Math.cos(angle) * ring.x),
    Math.round(HEART[1] + Math.sin(angle) * ring.y),
  ];
}

/** The view that looks from one point of the map to another. */
export function toward([ax, ay]: Point, [bx, by]: Point) {
  const angle = Math.atan2((by - ay) * 1.6, bx - ax);
  const eighth = Math.round((Math.PI / 2 - angle) / (Math.PI / 4));
  return (eighth + SIDES) % SIDES;
}

/** The figure under a point of the map; the nearer one wins. */
export function figureAt(x: number, y: number, ring: Ring) {
  let best: number | null = null;
  let front = -Infinity;
  for (let view = 0; view < SIDES; view += 1) {
    const [footX, footY] = placeOf(view, ring);
    const isIn =
      Math.abs(x - footX) < 27 && y > footY - TALL && y < footY + DEEP;
    if (isIn && footY > front) {
      front = footY;
      best = view;
    }
  }
  return best;
}

/** The paving of the court. */
export const isCourt = (x: number, y: number) =>
  ((x - HEART[0]) / 186) ** 2 + ((y - HEART[1]) / 118) ** 2 < 1;

/** The turntable and the wizard on it. */
export function isTable(x: number, y: number) {
  const [middleX, middleY] = HEART;
  const isOnTop = ((x - middleX) / 70) ** 2 + ((y - middleY) / 44) ** 2 < 1;
  const isWizard =
    Math.abs(x - middleX) < 30 && y > middleY - TALL && y < middleY;
  return isOnTop || isWizard;
}

/** When the visitor last had a hand in the scene, on the page clock. */
let touchedAt = -Infinity;
export const lastTouch = () => touchedAt;
export function touchCourt() {
  touchedAt = performance.now();
}

/** Turns the hand, the wizard and the panel to one view, and holds it. */
export function turnTo(view: number) {
  touchCourt();
  change({ facing: (view + SIDES * 4) % SIDES });
}

/** Whether something of the oasis under the pointer answers a click. */
let isReach = false;
export const hasReach = () => isReach;
export function setReach(next: boolean) {
  isReach = next;
}
