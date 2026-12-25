import type { Point } from "./route";

/** A row of frames in `folk.webp`. */
interface Row {
  u: number;
  v: number;
  frames: number;
  /** Milliseconds a frame stays. */
  ms: number;
}

export interface StripData extends Row {
  w: number;
  h: number;
  /** Upper left corner on the map, and the row it stands on. */
  x: number;
  y: number;
  base: number;
  /** How it answers a click: it hurries, or it jumps; without one, not at all. */
  react?: "rush" | "hop";
}

export interface WalkerData extends Row {
  w: number;
  h: number;
  /** The point between its feet, inside the frame. */
  foot: Point;
  faces: "left" | "right";
  /** Map pixels per second. */
  pace: number;
  /** A closed round, or one place to stay at; the third number is a rest there, in milliseconds. */
  path: [x: number, y: number, rest?: number][];
  /** `false` for what sits or swims on water. */
  shade?: boolean;
  /** Its path is in the air: in front of what stands there. */
  flies?: boolean;
  /** What it does while it rests. */
  idle?: Row;
}

/** `hamlet.json`: what lives in the painted picture of the first screen. */
export interface HamletData {
  strips: StripData[];
  walkers: WalkerData[];
}
