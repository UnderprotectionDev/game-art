import { drawContact, drawFrame, loopFrame } from "./vault-art";
import type { Context, Sheet } from "./vault-art";
import { laneAt } from "./vault-stage";
import type { Stage } from "./vault-stage";

const REACH = { row: 2, frames: 8, pace: 150, rounds: 2 };
const DOWN = 3900;
const UP = 700;
const HANG = REACH.frames * REACH.pace * REACH.rounds;
/** Height of the goblin with his longest arm, and of the crown. */
const GOBLIN = 50;
const CROWN = { row: 5, depth: 12, high: 30 };
const POP = [1, 2, 3, 4, 3, 4, 3, 4, 5, 6, 7];
const POP_PACE = 170;

/** The goblin on the rope, and who sits in the crown he wants. */
export class Rope {
  private startedAt = -1e6;
  /** When he was seen and shot up again. */
  private fledAt = -1e6;
  private poppedAt = -1e6;

  public start(time: number) {
    this.startedAt = time;
    this.fledAt = time + DOWN + HANG;
  }

  public isOver(time: number) {
    return time > this.fledAt + POP.length * POP_PACE;
  }

  public static crownAt(stage: Stage) {
    const { crown } = stage;
    return { x: crown, foot: laneAt(stage, crown, CROWN.depth) };
  }

  public static isOnCrown(stage: Stage, x: number, y: number) {
    const { x: at, foot } = Rope.crownAt(stage);
    return Math.abs(x - at) < 17 && y < foot + 3 && y > foot - CROWN.high;
  }

  /** Whether the hatchling in the crown can be seen. */
  public pop(time: number) {
    if (time - this.poppedAt > POP.length * POP_PACE) {
      this.poppedAt = time;
    }
  }

  /** As far down as the rope goes: a finger above the crown. */
  private static lowest(stage: Stage) {
    return Rope.crownAt(stage).foot - CROWN.high - GOBLIN + 1;
  }

  /** Where the rope comes out of the dark; on a phone, under the words. */
  private static roof({ isBeside, quiet }: Stage) {
    return isBeside ? 0 : Math.round(quiet.textBottom) + 12;
  }

  /** Top of the goblin: he comes down in pulls and leaves in one. */
  private topAt(stage: Stage, time: number) {
    const low = Rope.lowest(stage);
    const high = Rope.roof(stage) - GOBLIN;
    const age = time - this.startedAt;
    if (time > this.fledAt) {
      const gone = (time - this.fledAt) / UP;
      return low - (low - high) * Math.min(1, gone * gone);
    }
    const pulls = 7;
    const way = Math.min(1, age / DOWN) * pulls;
    const pull = Math.min(1, (way % 1) * 1.7);
    const share = Math.min(1, (Math.floor(way) + pull) / pulls);
    return high + (low - high) * share;
  }

  /** Startles him wherever he hangs. */
  public scare(time: number) {
    if (time < this.fledAt) {
      this.fledAt = time;
    }
  }

  public isOnGoblin(stage: Stage, time: number, x: number, y: number) {
    if (time > this.fledAt) {
      return false;
    }
    const top = this.topAt(stage, time);
    return Math.abs(x - stage.crown) < 18 && y > top && y < top + GOBLIN;
  }

  public update(time: number) {
    if (time > this.fledAt - 160 && time < this.fledAt + 60) {
      this.pop(time);
    }
  }

  private drawGoblin(
    context: Context,
    sheet: Sheet,
    stage: Stage,
    { time, still }: { time: number; still: boolean }
  ) {
    const top = Math.round(
      still ? Rope.lowest(stage) : this.topAt(stage, time)
    );
    const isGone = time > this.fledAt + UP || time < this.startedAt;
    if (!still && isGone) {
      return;
    }
    const roof = Rope.roof(stage);
    const long = Math.max(0, top + 2 - roof);
    context.save();
    context.beginPath();
    context.rect(0, roof, stage.width, stage.height);
    context.clip();
    const age = time - this.startedAt - DOWN;
    const isReaching = age > 0 && time < this.fledAt;
    context.fillStyle = "#2a1410";
    context.fillRect(stage.crown - 1, roof, 3, long);
    context.fillStyle = "#b9793c";
    context.fillRect(stage.crown, roof, 1, long);
    context.fillStyle = "#7a4522";
    for (let y = top - Math.floor(long / 4) * 4; y < top; y += 4) {
      context.fillRect(stage.crown, y, 1, 2);
    }
    let column = isReaching ? loopFrame(age, REACH.pace, REACH.frames) : 0;
    if (still) {
      column = 4;
    }
    const { row } = REACH;
    const foot = top + sheet.height - 1;
    drawFrame(context, sheet, { column, row, x: stage.crown, foot });
    context.restore();
  }

  public draw(
    context: Context,
    sheets: { tricks: Sheet; hatchlings: Sheet },
    stage: Stage,
    clock: { time: number; still: boolean }
  ) {
    const { x, foot } = Rope.crownAt(stage);
    const pop = Math.floor((clock.time - this.poppedAt) / POP_PACE);
    const column = clock.still ? 2 : (POP[pop] ?? 0);
    drawContact(context, x, foot, 16);
    drawFrame(context, sheets.hatchlings, { column, row: CROWN.row, x, foot });
    this.drawGoblin(context, sheets.tricks, stage, clock);
  }
}
