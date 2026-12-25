import { drawContact, drawFrame } from "./vault-art";
import type { Context, Sheet } from "./vault-art";
import { laneAt } from "./vault-stage";
import type { Stage } from "./vault-stage";

/** Rows of the blue one in `hatchlings.webp`; the amber one is six below. */
const ACTS = {
  pounce: { row: 0, frames: 8, pace: 95 },
  sleep: { row: 1, frames: 6, pace: 340 },
  chase: { row: 2, frames: 8, pace: 85 },
  slide: { row: 3, frames: 6, pace: 105 },
  flame: { row: 4, frames: 8, pace: 150 },
};
type Act = keyof typeof ACTS;
const AMBER = 6;
/** Columns of the chase without the coin that rolls in front. */
const BARE: [number, number][] = [
  [0, 31],
  [15, 48],
];

interface Task {
  act: Act;
  /** Goes there; without it the act is played in place. */
  to?: number;
  speed?: number;
  rounds?: number;
  isLeft?: boolean;
  /** The coin in front belongs to the act. */
  hasCoin?: boolean;
  /** Told when the task is done. */
  isDrop?: boolean;
}

interface Hatchling {
  x: number;
  depth: number;
  isLeft: boolean;
  since: number;
  tasks: Task[];
}

const DEPTHS = [36, 50];
const RUN = 104;
const BLUE = 0;
const YELLOW = 1;

/** On a narrow screen they stay below, on the ground of the old one. */
function footOf(stage: Stage, { x, depth }: Hatchling) {
  return stage.isBeside ? laneAt(stage, x, depth) : stage.ground - 1;
}

/** Two young dragons who sleep against the old one, now and then. */
export class Hatchlings {
  private pair: Hatchling[] = [];
  private homes = [0, 0];

  public settle(stage: Stage) {
    const { dragon, isBeside } = stage;
    this.homes = isBeside
      ? [dragon.x + 176, dragon.x + 212]
      : [dragon.x + 172, dragon.x + 208];
    this.pair = this.homes.map((x, index) => ({
      x,
      depth: DEPTHS[index] ?? 40,
      isLeft: false,
      since: 0,
      tasks: [],
    }));
  }

  public get isHome() {
    return this.pair.every(({ tasks }) => tasks.length === 0);
  }

  /** A coin, a slide down the gold, a fight and the first flame. */
  public play(stage: Stage, time: number) {
    const top = stage.wall * 0.4;
    const low = stage.wall * 0.74;
    const [blue = 0, amber = 0] = this.homes;
    this.give(BLUE, time, [
      { act: "flame", rounds: 0.25 },
      { act: "chase", to: top, hasCoin: true },
      { act: "slide", to: low - 18, speed: 82, isLeft: false },
      { act: "pounce", rounds: 3, isLeft: false },
      { act: "flame", rounds: 1, isLeft: false },
      { act: "pounce", rounds: 1, isLeft: false },
      { act: "chase", to: blue },
    ]);
    this.give(YELLOW, time, [
      { act: "flame", rounds: 0.5, isLeft: true },
      { act: "chase", to: top + 34 },
      { act: "slide", to: low + 18, speed: 78, isLeft: true },
      { act: "pounce", rounds: 3, isLeft: true },
      { act: "flame", rounds: 1.4, isLeft: true },
      { act: "chase", to: amber },
    ]);
  }

  /** The amber one runs for a thing at `x` and takes it up the hill. */
  public fetch(stage: Stage, time: number, x: number) {
    const [, home = 0] = this.homes;
    this.give(YELLOW, time, [
      { act: "flame", rounds: 0.2, isLeft: true },
      { act: "chase", to: x + 14 },
      { act: "pounce", rounds: 1, isLeft: true },
      { act: "chase", to: stage.wall * 0.36, isDrop: true },
      { act: "pounce", rounds: 1 },
      { act: "chase", to: home },
    ]);
  }

  /** Where the finder holds what it found, or null while its mouth is empty. */
  public burden(stage: Stage) {
    const amber = this.pair.at(YELLOW);
    const task = amber?.tasks.at(0);
    if (!amber || task?.isDrop !== true) {
      return null;
    }
    const foot = footOf(stage, amber);
    return { x: amber.x + (amber.isLeft ? -6 : 6), y: foot - 36 };
  }

  private give(index: number, time: number, tasks: Task[]) {
    const one = this.pair.at(index);
    if (one) {
      one.tasks = tasks;
      one.since = time;
    }
  }

  /** Wakes the one under the pointer: it answers with its small flame. */
  public poke(stage: Stage, time: number, x: number, y: number) {
    const index = this.at(stage, x, y);
    const one = index < 0 ? undefined : this.pair.at(index);
    if (!one) {
      return false;
    }
    if (one.tasks.length === 0) {
      this.give(index, time, [{ act: "flame", rounds: 1 }]);
    }
    return true;
  }

  public at(stage: Stage, x: number, y: number) {
    return this.pair.findIndex((one) => {
      const foot = footOf(stage, one);
      return Math.abs(x - one.x) < 17 && y < foot + 3 && y > foot - 30;
    });
  }

  public update(time: number, past: number) {
    for (const one of this.pair) {
      const task = one.tasks.at(0);
      if (!task) {
        continue;
      }
      const { frames, pace } = ACTS[task.act];
      let isDone = time - one.since > frames * pace * (task.rounds ?? 1);
      if (task.to !== undefined) {
        const way = task.to - one.x;
        const step = ((task.speed ?? RUN) * past) / 1000;
        isDone = Math.abs(way) <= step;
        one.x = isDone ? task.to : one.x + Math.sign(way) * step;
        one.isLeft = way < 0;
      }
      one.isLeft = task.isLeft ?? one.isLeft;
      if (isDone) {
        one.tasks.shift();
        one.since = time;
      }
    }
  }

  public actors(stage: Stage, sheet: Sheet, time: number, still: boolean) {
    return this.pair.map((one, index) => {
      const foot = footOf(stage, one);
      return {
        foot,
        draw: (context: Context) => {
          Hatchlings.draw(
            context,
            sheet,
            { one, index, foot },
            { time, still }
          );
        },
      };
    });
  }

  private static draw(
    context: Context,
    sheet: Sheet,
    { one, index, foot }: { one: Hatchling; index: number; foot: number },
    { time, still }: { time: number; still: boolean }
  ) {
    const task = one.tasks.at(0);
    const act = ACTS[task?.act ?? "sleep"];
    // They do not breathe in step.
    const age = task ? time - one.since : time + index * 760;
    const isSlide = task?.act === "slide";
    const step = Math.floor(age / act.pace);
    // The slide starts once and then goes on on its bottom.
    const column = isSlide && step > 1 ? 2 + (step % 4) : step % act.frames;
    // The blue one is drawn to the right, the amber one to the left.
    const isDrawnLeft = index === YELLOW;
    const isBare = task?.act === "chase" && task.hasCoin !== true;
    drawContact(context, one.x, foot, 13);
    drawFrame(context, sheet, {
      column: still ? 2 : column,
      row: act.row + index * AMBER,
      x: one.x,
      foot,
      isFlipped: task !== undefined && one.isLeft !== isDrawnLeft,
      ...(isBare && { only: BARE[index] }),
    });
  }
}
