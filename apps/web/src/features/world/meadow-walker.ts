import type { View } from "./draw";
import type { Picture } from "./images";
import { Dweller, HOP } from "./meadow-dweller";
import type { WalkerData } from "./meadow-hamlet";
import type { Box } from "./meadow-veil";

type Context = CanvasRenderingContext2D;

/** How high over its shadow something flies. */
const HEIGHT = 16;

/** Where a walker is on its round, and what it does there. */
export function placeOf({ path, pace }: WalkerData, clock: number) {
  const legs = path.map(([x, y, rest = 0], index) => {
    const [toX, toY] = path[(index + 1) % path.length] ?? [x, y];
    const way = Math.hypot(toX - x, toY - y);
    return { x, y, toX, toY, rest, walk: (way / pace) * 1000 };
  });
  const [first] = path;
  if (first !== undefined && path.length === 1) {
    const [x, y] = first;
    return { x, y, isLeft: false, isResting: false, since: clock };
  }
  const round = legs.reduce((sum, { rest, walk }) => sum + rest + walk, 0);
  let left = round === 0 ? 0 : clock % round;
  let before = legs.at(-1);
  for (const leg of legs) {
    const { x, y, toX, toY, rest, walk } = leg;
    if (left < rest) {
      const isLeft = before !== undefined && x < before.x;
      return { x, y, isLeft, isResting: true, since: left };
    }
    left -= rest;
    if (left < walk) {
      const share = left / walk;
      const at = { x: x + (toX - x) * share, y: y + (toY - y) * share };
      return { ...at, isLeft: toX < x, isResting: false, since: left };
    }
    left -= walk;
    before = leg;
  }
  const [x, y] = path[0] ?? [0, 0];
  return { x, y, isLeft: false, isResting: true, since: 0 };
}

/** Animals and people on their rounds. */
export class Walker extends Dweller {
  public readonly isLively = true;
  private readonly data: WalkerData;
  private lift = 0;
  private place: ReturnType<typeof placeOf>;

  public constructor(data: WalkerData) {
    super();
    this.data = data;
    this.place = placeOf(data, 0);
  }

  public get base() {
    return this.place.y + (this.data.flies === true ? HEIGHT : 0);
  }

  public get box(): Box {
    const { w, h, foot } = this.data;
    const reach = Math.max(foot[0], w - foot[0]);
    return {
      x: Math.round(this.place.x) - reach,
      y: Math.round(this.place.y) - foot[1] - HOP.high,
      width: reach * 2,
      height: h + HOP.high + 2 + (this.data.flies === true ? HEIGHT : 0),
    };
  }

  public step(past: number, time: number) {
    this.lift = this.liftAt(time);
    // It stands still for its jump.
    this.clock += this.lift > 0 ? 0 : past;
    this.place = placeOf(this.data, this.clock);
  }

  public draw(context: Context, sheet: Picture, view: View) {
    const { w, h, foot, faces, idle, shade = true, flies = false } = this.data;
    const { x, y, isLeft, isResting, since } = this.place;
    const row = isResting && idle ? idle : this.data;
    const isStanding = isResting && !idle;
    const frame = isStanding ? 0 : Math.floor(since / row.ms) % row.frames;
    const left = Math.round(x) - view.x;
    const top = Math.round(y) - view.y;
    if (shade) {
      const half = Math.round(w * 0.3);
      context.fillStyle = "rgba(20, 30, 34, 0.3)";
      context.fillRect(
        left - half,
        top - 1 + (flies ? HEIGHT : 0),
        half * 2,
        2
      );
    }
    context.save();
    context.translate(left, top - this.lift);
    if (isLeft !== (faces === "left")) {
      context.scale(-1, 1);
    }
    const from = row.u + frame * w;
    context.drawImage(sheet, from, row.v, w, h, -foot[0], -foot[1], w, h);
    context.restore();
  }
}
