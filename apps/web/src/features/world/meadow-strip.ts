import type { View } from "./draw";
import type { Picture } from "./images";
import { Dweller, HOP } from "./meadow-dweller";
import type { StripData } from "./meadow-hamlet";
import type { Box } from "./meadow-veil";

type Context = CanvasRenderingContext2D;

const RUSH = { span: 1700, times: 4 };

/** Water, wheels, smoke and people at work: they stay where they are. */
export class Strip extends Dweller {
  public readonly base: number;
  public readonly box: Box;
  public readonly isLively: boolean;
  private readonly data: StripData;
  private lift = 0;

  public constructor(data: StripData) {
    super();
    const { x, y, w, h, base, react } = data;
    this.data = data;
    this.base = base;
    this.isLively = react !== undefined;
    // A jump needs room over the head.
    const room = react === "hop" ? HOP.high : 0;
    this.box = { x, y: y - room, width: w, height: h + room };
  }

  public step(past: number, time: number) {
    const age = time - this.answeredAt;
    const { react } = this.data;
    const isRushing = react === "rush" && age >= 0 && age < RUSH.span;
    this.clock += past * (isRushing ? RUSH.times : 1);
    this.lift = react === "hop" ? this.liftAt(time) : 0;
  }

  public draw(context: Context, sheet: Picture, view: View) {
    const { u, v, w, h, x, y, frames, ms } = this.data;
    const frame = Math.floor(this.clock / ms) % frames;
    const top = y - view.y - this.lift;
    context.drawImage(sheet, u + frame * w, v, w, h, x - view.x, top, w, h);
  }
}
