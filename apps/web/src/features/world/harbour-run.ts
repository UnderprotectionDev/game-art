import type { Format } from "./engine-state";
import { SPOT } from "./harbour-layout";

/** Stages of a crate on the dock, by the millisecond each one ends. */
const STAGES = [
  ["open", 150],
  ["fill", 850],
  ["shut", 1250],
  ["stamp", 1950],
  ["carry", 2950],
  ["lift", 3100],
  ["swing", 3700],
  ["drop", 3900],
] as const;
type Stage = (typeof STAGES)[number][0] | "waiting" | "aboard";
/** When a crate hangs on the hook, and when it stands on board. */
export const HOOKED = 2950;
export const DROPPED = 3900;
/** The second crate follows the first one. */
export const SECOND = 2300;
export const LOADED = SECOND + DROPPED;
/** On a phone the ship picks the crate up from the steps. */
export const PACKED = 1250;
/** A docker walks back with empty hands. */
const RETURN = 600;
/** Milliseconds a goodbye lasts before the next ship and its crates come. */
const FAREWELL = 2600;

export interface Step {
  stage: Stage;
  /** How far the stage has come, 0 to 1. */
  share: number;
}
/** What happens to a crate, by the time since it was put down. */
export function stepAt(age: number): Step {
  if (age < 0) {
    return { stage: "waiting", share: 0 };
  }
  let start = 0;
  for (const [stage, end] of STAGES) {
    if (age < end) {
      return { stage, share: (age - start) / (end - start) };
    }
    start = end;
  }
  return { stage: "aboard", share: 1 };
}

export interface Worker {
  x: number;
  pose: "stand" | "walk" | "carry";
  isLeft: boolean;
}
/** The docker of one crate; both end where the other one began. */
export function workerAt(age: number, index: number): Worker {
  const near = SPOT.crate - 5;
  const home = index === 0 ? near : SPOT.wheel;
  const end = index === 0 ? SPOT.wheel : near;
  const hook = SPOT.hook - 8;
  const { stage, share } = stepAt(age);
  if (stage === "waiting") {
    // The next one steps up as soon as the crate is free.
    const step = Math.min(1, Math.max(0, (age + 550) / 500));
    const x = home + (near - home) * step;
    const isWalking = step > 0 && step < 1 && index > 0;
    return { x, pose: isWalking ? "walk" : "stand", isLeft: index > 0 };
  }
  if (age < HOOKED) {
    const way = stage === "carry" ? share : 0;
    const pose = stage === "carry" ? "carry" : "stand";
    return { x: near + (hook - near) * way, pose, isLeft: false };
  }
  // The second one lets the first one pass before it walks back.
  const pace = index === 0 ? RETURN : RETURN * 2;
  const back = Math.min(1, (age - HOOKED) / pace);
  const x = hook + (end - hook) * back;
  return { x, pose: back < 1 ? "walk" : "stand", isLeft: true };
}

/** One ship with its two crates, from the open sky to the gate. */
export interface Run {
  format: Format;
  /** Revision of the owl on board. */
  revision: number;
  /** Ordered in the panel; the others sail by themselves. */
  isOrdered: boolean;
  /** Milliseconds of loading, already sped up. */
  age: number;
  /** Milliseconds since the ship came into sight. */
  shipAge: number;
  /** Milliseconds since it cast off. */
  sailing: number | null;
  x: number;
  y: number;
  /** Where the art leaves the panel. */
  from: readonly [number, number] | null;
}

export const newRun = (
  order: Pick<Run, "format" | "revision" | "isOrdered" | "from">
): Run => {
  const start = order.isOrdered ? 0 : -FAREWELL;
  const clocks = { age: start * 1.5, shipAge: start, sailing: null };
  return { ...order, ...clocks, x: -1000, y: 0 };
};

/** A visitor does not wait as long as a tide. */
const HURRY = 1.9;
export const paceOf = ({ isOrdered }: Run) => (isOrdered ? HURRY : 1);

/** Whether a loaded ship may leave now. */
export function maySail(
  run: Run,
  world: { isPlayed: boolean; isOver: boolean; isPhone: boolean }
) {
  if (run.sailing !== null || run.age < (world.isPhone ? PACKED : LOADED)) {
    return false;
  }
  return run.isOrdered || (!world.isPlayed && world.isOver);
}
