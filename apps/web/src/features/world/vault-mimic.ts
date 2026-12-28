import { drawContact, drawFrame } from "./vault-art";
import type { Context, Sheet } from "./vault-art";
import { laneAt } from "./vault-stage";
import type { Stage } from "./vault-stage";

const SNAP = { row: 1, frames: 8, pace: 95 };
const BLINK = { row: 0, frames: 8, pace: 110, every: 4600 };
const MIMIC = { depth: 38, reach: 30 };
const MEAL = 1300;

/** A chest among the chests. It bites whatever comes near. */
export class Mimic {
  private snappedAt = -1e6;

  public static placeAt(stage: Stage) {
    const x = Math.round(stage.wall * (stage.isBeside ? 0.13 : 0.16));
    return { x, foot: laneAt(stage, x, MIMIC.depth) };
  }

  public static isNear(stage: Stage, x: number, y: number) {
    const { x: at, foot } = Mimic.placeAt(stage);
    return Math.hypot(x - at, y - foot + 18) < MIMIC.reach;
  }

  /** It leaps for a treasure, which lands on the hill just behind it. */
  public static canCatch(stage: Stage, x: number, y: number) {
    const { x: at, foot } = Mimic.placeAt(stage);
    return Math.abs(x - at) < MIMIC.reach && y > foot - 76 && y < foot + 8;
  }

  /** Whether it bites now; it needs a moment between two bites. */
  public snap(time: number) {
    if (time - this.snappedAt < MEAL + 600) {
      return false;
    }
    this.snappedAt = time;
    return true;
  }

  public draw(
    context: Context,
    sheet: Sheet,
    stage: Stage,
    { time, still }: { time: number; still: boolean }
  ) {
    const { x, foot } = Mimic.placeAt(stage);
    const age = time - this.snappedAt;
    const isOpen = still || age < SNAP.pace * SNAP.frames;
    const blink = (time % BLINK.every) / BLINK.pace;
    const idle = Math.floor(blink) < BLINK.frames ? Math.floor(blink) : 0;
    const bite = still ? 3 : Math.floor(age / SNAP.pace);
    drawContact(context, x, foot, 19);
    drawFrame(context, sheet, {
      column: isOpen ? bite : idle,
      row: isOpen ? SNAP.row : BLINK.row,
      x,
      foot,
    });
  }
}
