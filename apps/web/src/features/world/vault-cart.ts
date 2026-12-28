import { drawFrame, loopFrame } from "./vault-art";
import type { Context, Sheet } from "./vault-art";
import type { Stage } from "./vault-stage";

const PACE = 58;
const RIDE = { row: 0, frames: 8, pace: 105 };
/** The tip, frame by frame: he looks down, leans back, laughs. */
const TIP = [0, 1, 2, 3, 4, 5, 4, 5, 4, 5, 2, 1, 6, 7, 6, 7];
const TIP_PACE = 135;
/** Coins fall while the box hangs over the edge. */
const POUR = { from: 3 * TIP_PACE, to: 10 * TIP_PACE, every: 58 };
/** The dark of the tunnel, and the post it is seen behind. */
const TUNNEL = { from: 88, start: 62 };
const HALF = 28;

/** The goblin's mine cart: out of the tunnel, over the edge, and home. */
export class Cart {
  private startedAt = -1e6;
  private pouredAt = 0;
  private stop = 0;

  public start(stage: Stage, time: number) {
    this.startedAt = time;
    this.pouredAt = time;
    this.stop = stage.railEnd - 20;
  }

  private get way() {
    return ((this.stop - TUNNEL.start) / PACE) * 1000;
  }

  public isOver(time: number) {
    return time - this.startedAt > this.way * 2 + TIP.length * TIP_PACE;
  }

  /** Coins that leave the cart now, with the place they fall from. */
  public pour(stage: Stage, time: number) {
    const age = time - this.startedAt - this.way;
    if (
      stage.rail === null ||
      age < POUR.from ||
      age > POUR.to ||
      time - this.pouredAt < POUR.every
    ) {
      return null;
    }
    this.pouredAt = time;
    return { x: this.stop + 20, y: stage.rail - 8 };
  }

  /** Where the cart is, for the pointer. */
  public at(stage: Stage, time: number, x: number, y: number) {
    if (stage.rail === null || this.isOver(time)) {
      return false;
    }
    const { rail } = stage;
    const near = Math.abs(x - this.placeAt(time)) < 22;
    return near && y < rail && y > rail - 48;
  }

  /** He tips the cart where he stands when somebody pokes him. */
  public poke(time: number) {
    const age = time - this.startedAt;
    if (age < this.way && age > 900) {
      this.stop = this.placeAt(time);
      this.startedAt = time - this.way;
    }
  }

  private placeAt(time: number) {
    const age = time - this.startedAt;
    const tip = TIP.length * TIP_PACE;
    if (age < this.way) {
      return TUNNEL.start + (age / 1000) * PACE;
    }
    if (age < this.way + tip) {
      return this.stop;
    }
    return this.stop - ((age - this.way - tip) / 1000) * PACE;
  }

  public draw(
    context: Context,
    sheet: Sheet,
    stage: Stage,
    { time, still }: { time: number; still: boolean }
  ) {
    if (stage.rail === null || (!still && this.isOver(time))) {
      return;
    }
    const age = time - this.startedAt - this.way;
    const isTipping = still || (age >= 0 && age < TIP.length * TIP_PACE);
    const x = still ? stage.railEnd - 20 : this.placeAt(time);
    const { row, pace, frames } = RIDE;
    const column = still ? 4 : (TIP[Math.floor(age / TIP_PACE)] ?? 0);
    // Inside the tunnel only what has passed the first post is seen.
    const hidden = Math.max(0, Math.ceil(TUNNEL.from - (x - HALF)));
    if (hidden < HALF * 2) {
      drawFrame(context, sheet, {
        column: isTipping ? column : loopFrame(time, pace, frames),
        row: isTipping ? 1 : row,
        x,
        foot: stage.rail,
        only: [hidden, HALF * 2],
      });
    }
  }
}
