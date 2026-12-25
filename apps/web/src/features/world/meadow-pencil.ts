import type { View } from "./draw";
import type { Picture } from "./images";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

/** The two rows of `pencil.webp`: on its way, and at work. */
const FLY = { v: 0, w: 30, h: 27, ms: 70, reach: 11 };
const DRAW = { v: 27, w: 28, h: 29, ms: 60, reach: 3 };
const FRAMES = 8;

const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share;

/** The pencil on its wings, the brush of the first screen. */
export class Pencil {
  /** Its tip on the map; that is where it paints. */
  public tip: Point;
  public isDrawing = false;
  private isLeft = false;

  public constructor(tip: Point) {
    this.tip = tip;
  }

  /** Goes a part of the way; `lag` is the time it stays behind. */
  public follow([x, y]: Point, past: number, lag: number) {
    const [fromX, fromY] = this.tip;
    const share = 1 - Math.exp(-past / lag);
    this.isLeft = Math.abs(x - fromX) > 3 ? x < fromX : this.isLeft;
    this.tip = [mix(fromX, x, share), mix(fromY, y, share)];
  }

  public draw(context: Context, sheet: Picture, view: View, time: number) {
    const x = Math.round(this.tip[0] - view.x);
    const y = Math.round(this.tip[1] - view.y);
    const { v, w, h, ms, reach } = this.isDrawing ? DRAW : FLY;
    const frame = Math.floor(time / ms) % FRAMES;
    if (!this.isDrawing) {
      context.fillStyle = "rgba(20, 30, 34, 0.24)";
      context.fillRect(x - 5, y + 15, 14, 3);
      context.fillRect(x - 3, y + 14, 10, 5);
    }
    // The tip sits in the lower left corner of its frame.
    context.save();
    context.translate(x, y);
    if (!this.isDrawing && !this.isLeft) {
      context.scale(-1, 1);
    }
    context.drawImage(sheet, frame * w, v, w, h, reach - w / 2, -h, w, h);
    context.restore();
  }
}
