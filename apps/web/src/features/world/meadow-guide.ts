import type { View } from "./draw";
import { BLOCK } from "./meadow-veil";
import type { Veil } from "./meadow-veil";
import type { Point } from "./route";

/**
 * The way the pencil takes by itself: once around the wizard, up to the
 * bridge and the tree house, over to the mill, and down along the road.
 */
const ROUTE: Point[] = [
  [398, 178],
  [372, 150],
  [334, 176],
  [336, 226],
  [384, 240],
  [434, 212],
  [452, 158],
  [414, 104],
  [364, 74],
  [306, 96],
  [284, 150],
  [284, 214],
  [298, 288],
  [350, 312],
  [416, 290],
  [470, 250],
  [520, 206],
  [548, 142],
  [530, 78],
  [474, 48],
  [408, 34],
  [326, 34],
  [250, 48],
  [226, 108],
  [218, 176],
  [168, 196],
  [138, 146],
  [150, 88],
  [104, 52],
  [60, 96],
  [72, 164],
  [96, 232],
  [168, 262],
  [236, 246],
  [240, 322],
  [310, 372],
  [378, 372],
  [440, 340],
  [506, 312],
  [560, 268],
];
/** Map pixels from the edge of the window the tip keeps. */
const MARGIN = 14;
/** Seconds the whole window may take. */
const SPAN = 13;
/** Share of a stroke that falls on closed ground, and its width. */
const YIELD = 62;

const clamp = (value: number, from: number, to: number) =>
  Math.min(to, Math.max(from, value));

/** Leads the pencil when nobody else does. */
export class Guide {
  private speed: Point = [0, 0];
  private goal: Point | null = null;

  /** Forgets its swing, before it takes over again. */
  public rest() {
    this.speed = [0, 0];
    this.goal = null;
  }

  /** The next closed place on the way, or the nearest closed one. */
  public static next(veil: Veil, view: View, [x, y]: Point): Point | null {
    const left = view.x + MARGIN;
    const top = view.y + MARGIN;
    const right = view.x + view.width - MARGIN;
    const bottom = view.y + view.height - MARGIN;
    const next = ROUTE.find(
      ([atX, atY]) =>
        atX > left &&
        atX < right &&
        atY > top &&
        atY < bottom &&
        !veil.isOpenAt(atX, atY)
    );
    if (next) {
      return next;
    }
    let best: Point | null = null;
    let near = Infinity;
    const width = right - left;
    const height = bottom - top;
    for (const [column, row] of veil.closedIn({
      x: left,
      y: top,
      width,
      height,
    })) {
      const at: Point = [(column + 0.5) * BLOCK, (row + 0.5) * BLOCK];
      const away = Math.hypot(at[0] - x, at[1] - y);
      if (away < near) {
        near = away;
        best = at;
      }
    }
    return best;
  }

  /** One calm step from a point; it swings round every corner. */
  public step(veil: Veil, view: View, [x, y]: Point, past: number): Point {
    if (!this.goal || veil.isOpenAt(...this.goal)) {
      this.goal = Guide.next(veil, view, [x, y]);
    }
    const { goal } = this;
    if (!goal) {
      return [x, y];
    }
    const pace = clamp(
      (view.width * view.height * 0.65) / YIELD / SPAN,
      95,
      220
    );
    const way = Math.max(1, Math.hypot(goal[0] - x, goal[1] - y));
    const turn = 1 - Math.exp(-past / 210);
    const [speedX, speedY] = this.speed;
    this.speed = [
      speedX + (((goal[0] - x) / way) * pace - speedX) * turn,
      speedY + (((goal[1] - y) / way) * pace - speedY) * turn,
    ];
    return [
      x + (this.speed[0] * past) / 1000,
      y + (this.speed[1] * past) / 1000,
    ];
  }
}
