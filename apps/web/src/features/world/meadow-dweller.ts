import type { View } from "./draw";
import type { Picture } from "./images";
import type { Box } from "./meadow-veil";

type Context = CanvasRenderingContext2D;

/** Two jumps, and the room they need over the head. */
export const HOP = { span: 640, high: 7 };

/** Something of the hamlet that moves, and answers. */
export abstract class Dweller {
  protected clock = 0;
  protected answeredAt = -Infinity;

  public abstract readonly base: number;
  public abstract readonly box: Box;
  /** Whether it answers a click. */
  public abstract readonly isLively: boolean;
  public abstract draw(context: Context, sheet: Picture, view: View): void;

  /** It answers a click, or cheers a little later. */
  public react(time: number) {
    this.answeredAt = time;
  }

  public abstract step(past: number, time: number): void;

  public covers(x: number, y: number) {
    const { box } = this;
    const isAcross = x >= box.x && x < box.x + box.width;
    return isAcross && y >= box.y && y < box.y + box.height;
  }

  /** Two jumps, the second one lower. */
  protected liftAt(time: number) {
    const age = (time - this.answeredAt) / HOP.span;
    return age < 0 || age >= 1
      ? 0
      : Math.round(
          Math.abs(Math.sin(age * Math.PI * 2)) * HOP.high * (1 - age * 0.6)
        );
  }
}
