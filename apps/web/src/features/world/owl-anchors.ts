import { BIRD, bodyOf } from "./owl-clips";
import type { Body, Clip } from "./owl-clips";
import type { Point } from "./route";

/** Skull and neck of the four sitting owls. */
const SITTING: { head: Point; neck: Point }[] = [
  { head: [32, 22], neck: [32, 42] },
  { head: [29, 24], neck: [29, 41] },
  { head: [32, 20], neck: [32, 42] },
  { head: [32, 26], neck: [32, 45] },
];
/** Rows a sitting head moves from frame to frame, down is positive. */
const BREATH = [
  [0, -1, -2, -1],
  [0, 0, 1, 1],
];

/** The same for a level owl from the side. */
const FLYING: { head: Point; neck: Point }[] = [
  { head: [46, 23], neck: [43, 32] },
  { head: [46, 23], neck: [43, 32] },
  { head: [46, 22], neck: [43, 32] },
  { head: [46, 22], neck: [43, 32] },
];
/** Degrees a drawing is turned, nose up. The roll keeps its head level. */
const TURNS: Partial<Record<Body, number[]>> = {
  dive: [0, -12, -27, -45, -59, -62, -61, -55, -41, -22, -6, 0],
  loop: [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330],
  brake: [0, 3, 6, 9, 12, 14, 14, 14, 12, 10, 8, 8],
};
/** Pixels a drawing is moved inside its cell. */
const SHIFTS: Partial<Record<Body, Point[]>> = {
  brake: [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4].map((y) => [0, y]),
  takeoff: [5, 7, 7, 4, 1, -1, -2, -2, -1, 0, 0, 0].map((y) => [0, y]),
  cast: [0, 0, 0, 0, 1, 2, 3, 3, 2, 1, 0, 0].map((x) => [x, 0]),
};

export interface Fit {
  /** Drawn from the side, on the way to the right. */
  isSide: boolean;
  /** Degrees, nose up. */
  angle: number;
  head: Point;
  neck: Point;
}

/** Where a hat and a lantern sit on one drawing. */
export function fitOf(owl: number, clip: Clip, frame: number): Fit {
  const body = bodyOf(clip);
  if (body === "sit") {
    const { head, neck } = SITTING[owl] ?? { head: [32, 22], neck: [32, 42] };
    const y = BREATH[owl === 0 ? 0 : 1]?.[frame % 4] ?? 0;
    return {
      isSide: false,
      angle: 0,
      head: [head[0], head[1] + y],
      neck: [neck[0], neck[1] + y],
    };
  }
  const { head, neck } = FLYING[owl] ?? { head: [46, 23], neck: [43, 32] };
  const angle = TURNS[body]?.[frame] ?? 0;
  const [shiftX, shiftY] = SHIFTS[body]?.[frame] ?? [0, 0];
  const turn = (angle * Math.PI) / 180;
  const middle = BIRD / 2 - 0.5;
  const place = ([x, y]: Point): Point => {
    const [fromX, fromY] = [x - middle, y - middle];
    return [
      Math.round(
        middle + fromX * Math.cos(turn) + fromY * Math.sin(turn) + shiftX
      ),
      Math.round(
        middle - fromX * Math.sin(turn) + fromY * Math.cos(turn) + shiftY
      ),
    ];
  };
  return { isSide: true, angle, head: place(head), neck: place(neck) };
}
