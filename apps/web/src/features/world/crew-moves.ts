import type { Point } from "./route";

/** How the pieces move, as plain functions of time. */

/** A cell of a crew sheet: its left edge and its side. */
interface Cell {
  u: number;
  size: 64 | 80;
}

/** Four drawings at rest, six of a hop and five of the trick, in one row. */
const REST_AT = 0;
const HOP_AT = 256;
const TRICK_AT = 640;
const rest = (index: number): Cell => ({ u: REST_AT + index * 64, size: 64 });
const act = (index: number): Cell => ({ u: TRICK_AT + index * 80, size: 80 });
export const hopCell = (frame: number): Cell => ({
  u: HOP_AT + frame * 64,
  size: 64,
});

type Clip = readonly (readonly [cell: Cell, time: number])[];

const TRICK: Clip = [
  [rest(0), 120],
  [rest(3), 90],
  [rest(2), 90],
  [act(0), 90],
  [act(1), 90],
  [act(2), 100],
  // The best moment stays long enough to be seen.
  [act(3), 460],
  [act(4), 130],
  [rest(1), 110],
  [rest(0), 160],
];
const IDLE: Clip = [
  [rest(0), 400],
  [rest(1), 150],
  [rest(2), 180],
  [rest(0), 220],
  [rest(3), 90],
  [rest(0), 350],
];
const lengthOf = (clip: Clip) => clip.reduce((sum, [, time]) => sum + time, 0);
export const TRICK_TIME = lengthOf(TRICK);
/** In the middle of the held drawing. */
export const PEAK = 700;
const IDLE_TIME = lengthOf(IDLE);

function cellAt(clip: Clip, age: number): Cell {
  let left = age;
  for (const [cell, time] of clip) {
    if (left < time) {
      return cell;
    }
    left -= time;
  }
  return clip[0]?.[0] ?? rest(0);
}

export const trickCell = (age: number) => cellAt(TRICK, age);

/** Everyone breathes at a pace of their own, with a pause of their own. */
export function idleCell(clock: number, seed: number) {
  const pause = 300 + ((seed * 487) % 1100);
  const pace = 0.86 + ((seed * 31) % 10) / 32;
  return cellAt(IDLE, (clock * pace + seed * 613) % (IDLE_TIME + pause));
}

/** One jump of a way. */
export interface Leg {
  from: Point;
  to: Point;
  time: number;
  /** Height of the arc over the straight line. */
  lift: number;
  /** Row it is drawn in; without one that is the ground under it. */
  base: number | null;
}

const REACH = 34;
const HOP_TIME = 400;

const gap = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const mix = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

/** Even hops along a broken line. */
export function hops(line: Point[]): Leg[] {
  return line.slice(1).flatMap((to, index) => {
    const from = line[index] ?? to;
    const length = gap(from, to);
    if (length < 3) {
      return [];
    }
    const count = Math.max(1, Math.round(length / REACH));
    return Array.from({ length: count }, (_, hop) => ({
      from: mix(from, to, hop / count),
      to: mix(from, to, (hop + 1) / count),
      time: HOP_TIME,
      lift: 13,
      base: null,
    }));
  });
}

/** One big leap for each part of a line, up to a roof or down from it. */
export function leaps(line: Point[], base: number): Leg[] {
  return line.slice(1).map((to, index) => {
    const from = line[index] ?? to;
    const rise = Math.abs(from[1] - to[1]);
    return {
      from,
      to,
      time: 430 + rise * 2.4,
      lift: 16 + rise * 0.24,
      base,
    };
  });
}

/** A hop on the spot. */
export const bounce = (at: Point, base: number | null): Leg => ({
  from: at,
  to: at,
  time: HOP_TIME,
  lift: 15,
  base,
});

/** Share of a hop on the ground, before it takes off and after it lands. */
const CROUCH = 0.17;
const LAND = 0.84;

export interface Pose {
  /** Where its shadow is. */
  at: Point;
  lift: number;
  frame: number;
  base: number | null;
  /** -1 to the left, 1 to the right, 0 on the spot. */
  way: number;
  isDone: boolean;
  /** Jumps it has finished. */
  done: number;
}

/** Where a piece is on its way: it only gets on while it is in the air. */
export function poseAt(legs: Leg[], age: number): Pose {
  let left = age;
  let done = 0;
  for (const { from, to, time, lift, base } of legs) {
    if (left >= time) {
      left -= time;
      done += 1;
      continue;
    }
    const share = left / time;
    const t = Math.min(1, Math.max(0, (share - CROUCH) / (LAND - CROUCH)));
    const air = 1 + Math.min(3, Math.floor(t * 4));
    const landed = share >= LAND ? 5 : air;
    return {
      at: mix(from, to, t),
      lift: 4 * t * (1 - t) * lift,
      frame: share < CROUCH ? 0 : landed,
      base,
      way: Math.sign(Math.round(to[0] - from[0])),
      isDone: false,
      done,
    };
  }
  const last = legs.at(-1);
  return {
    at: last?.to ?? [0, 0],
    lift: 0,
    frame: 5,
    base: last?.base ?? null,
    way: 0,
    isDone: true,
    done,
  };
}
