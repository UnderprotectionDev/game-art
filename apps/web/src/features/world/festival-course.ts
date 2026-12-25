import type { Point } from "./route";

const clamp = (value: number) => Math.min(1, Math.max(0, value));
export const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share;
export const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
export const wrap = (value: number, size: number) =>
  ((value % size) + size) % size;

/** Where the page leaves room in the sky, in art pixels. */
export interface Layout {
  width: number;
  height: number;
  isNarrow: boolean;
  /** Lower right corner of the headline. */
  title: Point;
  /** Upper edge of the panel. */
  panel: number;
  /** Height at which the owl flies while nobody steers it. */
  owl: number;
  /** Height of the lane the broom racers use. */
  lane: number;
  /** The two moorings beside the owl's lane. */
  left: Point;
  right: Point;
}

export function layoutOf(width: number, height: number): Layout {
  const owl = height * 0.4;
  if (width < 300) {
    const panel = height - 205;
    return {
      width,
      height,
      isNarrow: true,
      title: [width * 0.8, 54],
      panel,
      owl,
      lane: panel - 20,
      left: [width * 0.27, 106],
      right: [width + 90, 104],
    };
  }
  const isLow = height < 260;
  const foot = isLow ? 42 : 66;
  const panel = height - 97;
  return {
    width,
    height,
    isNarrow: false,
    title: [isLow ? 150 : width * 0.425, foot],
    panel,
    owl,
    lane: Math.min(height * 0.62, panel - 24),
    left: [width * 0.105, foot + 58],
    right: [width * 0.885, isLow ? 98 : 140],
  };
}

/** Highest place in the sky at which something clears the headline. */
export function under(
  { title, isNarrow }: Layout,
  x: number,
  half: Point,
  high: number
) {
  const low = title[1] + half[1];
  if (isNarrow) {
    return low;
  }
  const past = smooth((x - half[0] - title[0] + 20) / 90);
  return mix(Math.max(low, high), high, past);
}

/** Moorings passed on the way over the four lands. */
export const MOORINGS = 7;

/**
 * How many moorings are passed. The scroll asks for the next pair, and the
 * fleet then glides there in its own time, so no island ever hangs halfway.
 */
export class Tide {
  public passed: number | null = null;

  public move(progress: number, past: number, isJump: boolean) {
    const asked = progress * MOORINGS;
    const goal = Math.round(asked) + (asked - Math.round(asked)) * 0.1;
    if (isJump || this.passed === null) {
      this.passed = goal;
      return;
    }
    const gap = goal - this.passed;
    const pace = Math.max(0.42, Math.abs(gap) * 1.6) * (past / 1000);
    this.passed +=
      Math.sign(gap) *
      Math.min(pace, Math.abs(gap) * (past / 420), Math.abs(gap));
  }
}

/**
 * Islands and balloons take turns: one is moored left of the owl, the next
 * one right of it. When they move on they pass over the owl's lane.
 */
export function mooring(layout: Layout, index: number, passed: number) {
  const { left, right, width, isNarrow, owl, title } = layout;
  const steps = index - passed;
  const from = Math.floor(steps);
  const part = steps - from;
  const gap = right[0] - left[0];
  const xOf = (step: number) => {
    if (step === 0) {
      return left[0];
    }
    if (step === 1) {
      return right[0];
    }
    return step < 0 ? -90 + (step + 1) * gap : width + 90 + (step - 2) * gap;
  };
  const x = mix(xOf(from), xOf(from + 1), part);
  if (isNarrow) {
    return [x, left[1]] as Point;
  }
  // Over the owl's lane, but never behind the headline or the small map.
  const high = Math.max(66, owl - 88);
  const up = smooth((x - title[0] - 44) / 64);
  const down = smooth((x - right[0] + 74) / 64);
  return [x, mix(mix(left[1], high, up), right[1], down)] as Point;
}
