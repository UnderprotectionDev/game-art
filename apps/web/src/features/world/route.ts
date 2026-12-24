import type { Skirt } from "./wind";

export type Point = [x: number, y: number];

interface WorldProp {
  /** Position in the prop atlas. */
  u: number;
  v: number;
  w: number;
  h: number;
  /** Position in the world, and the baseline used for depth. */
  x: number;
  y: number;
  base: number;
  /** What it shows, such as `oak` or `lamp`. */
  kind: string;
}

export interface WorldData {
  width: number;
  height: number;
  /** The road, as the wizard's foot points from top to bottom. */
  road: Point[];
  /** Where the walk pauses, one point per stop. */
  stops: Point[];
  props: WorldProp[];
  lights: Point[];
  /** Where the four candidates sit. */
  perches: Point[];
  /** Where the familiars of the recipe land. */
  yard: Point[];
  people: Point[];
  /** The four kilns of the running job, left to right. */
  kilns: Point[];
  targets: Point[];
  /** Middle of the sundial. */
  dial: Point;
  /** Atlas pieces the map does not place itself. */
  spare: { kind: string; u: number; v: number; w: number; h: number }[];
  /** Tufts that grow against the foot of a prop. */
  skirts: Skirt[];
  /** The maps along the road, each with its first row. */
  regions: { id: string; top: number }[];
}

export interface Route {
  length: number;
  /** Position and heading (radians, 0 = east, π/2 = south) at a distance. */
  at: (distance: number) => { x: number; y: number; heading: number };
  /** Distance of the road point closest to `point`. */
  near: (point: Point) => number;
}

export function createRoute(road: Point[]): Route {
  const marks = [0];
  for (let i = 1; i < road.length; i += 1) {
    const [ax, ay] = road[i - 1] ?? [0, 0];
    const [bx, by] = road[i] ?? [0, 0];
    marks.push((marks[i - 1] ?? 0) + Math.hypot(bx - ax, by - ay));
  }
  const length = marks.at(-1) ?? 0;
  const segment = (distance: number) => {
    let low = 1;
    let high = road.length - 1;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if ((marks[middle] ?? 0) < distance) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    return low;
  };
  const place = (distance: number) => {
    const d = Math.min(length, Math.max(0, distance));
    const i = segment(d);
    const [ax, ay] = road[i - 1] ?? [0, 0];
    const [bx, by] = road[i] ?? [ax, ay];
    const from = marks[i - 1] ?? 0;
    const t = (d - from) / Math.max(1, (marks[i] ?? 0) - from);
    return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t };
  };
  return {
    length,
    at: (distance) => {
      // Look a little both ways so the heading never flickers on a bend.
      const before = place(distance - 14);
      const after = place(distance + 14);
      return {
        ...place(distance),
        heading: Math.atan2(after.y - before.y, after.x - before.x),
      };
    },
    near: ([x, y]) => {
      let best = 0;
      let closest = Infinity;
      for (let d = 0; d <= length; d += 2) {
        const point = place(d);
        const gap = Math.hypot(point.x - x, point.y - y);
        if (gap < closest) {
          closest = gap;
          best = d;
        }
      }
      return best;
    },
  };
}
