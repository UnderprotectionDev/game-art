import type { SlotState } from "./choices";
import type { View } from "./draw";
import type { Effects } from "./effects";
import {
  BIRD,
  drawFrame,
  drawShadow,
  GOBLIN,
  KILNS,
  STOKERS,
  TORTOISE,
} from "./foundry-art";
import type { Context } from "./foundry-art";
import type { Picture } from "./images";
import type { Point } from "./route";

/** Rows of the goblin in the sheet, with their frames and pace. */
const ACTS = {
  carry: { row: 0, frames: 6, pace: 115 },
  shovel: { row: 1, frames: 8, pace: 110 },
  rope: { row: 2, frames: 6, pace: 140 },
  tea: { row: 3, frames: 4, pace: 380 },
  panic: { row: 4, frames: 6, pace: 85 },
  joy: { row: 5, frames: 6, pace: 105 },
};
type Act = keyof typeof ACTS;

const JOY = ACTS.joy.pace * ACTS.joy.frames;
/** The one who tips the crucible, and the beam his rope hangs from. */
const ROPER: Point = [440, 1652];
const BEAM = 1559;
/** Between a heap of coal and the stoker, there and back. */
const PATHS: { heap: Point; to: number }[] = [
  { heap: [117, 1799], to: 168 },
  { heap: [469, 1799], to: 420 },
];
const STROLL = 27;
/** Tea is drunk far from the fire, and dropped when a kiln goes out. */
const BENCH: Point = [548, 1801];
const ALARM: [from: number, to: number] = [394, 434];
const RUN = 118;

export interface Shift {
  view: View;
  time: number;
  still: boolean;
  slots: SlotState[];
  /** When each kiln last gave its dragonet. */
  popped: number[];
  /** Frame of the crucible: the rope is pulled as it tips. */
  pour: number;
  effects: Effects;
}

interface Pose {
  act: Act;
  frame: number;
  x: number;
  y: number;
  isLeft: boolean;
}

/** The soot goblins, and the beasts that pass through their town. */
export class Crew {
  private readonly cheered = Array.from({ length: 6 }, () => -Infinity);
  private runnerX = BENCH[0];
  private isRunnerLeft = true;
  private last = 0;
  private startledAt = -Infinity;
  private readonly threw = [-1, -1];
  private readonly trips = PATHS.map(({ heap }) => ({
    x: heap[0],
    isOut: false,
    since: 0,
  }));
  /** Where each goblin was drawn last, for the pointer. */
  private poses: Pose[] = [];
  private tortoise: Point = [-200, 0];
  /** Way of the tortoise since it came in from the left. */
  private walked = 190;

  private under(x: number, y: number) {
    return this.poses.findLastIndex(
      (pose) => Math.abs(x - pose.x) < 17 && y < pose.y + 3 && y > pose.y - 38
    );
  }

  private isShell(x: number, y: number) {
    const [shellX, shellY] = this.tortoise;
    return Math.abs(x - shellX) < 34 && y < shellY + 2 && y > shellY - 46;
  }

  public at(x: number, y: number) {
    return this.under(x, y) !== -1 || this.isShell(x, y);
  }

  /** A goblin jumps for the visitor; the tortoise stretches its neck. */
  public poke(x: number, y: number, time: number, effects: Effects) {
    const index = this.under(x, y);
    if (index === -1) {
      this.startledAt = time;
    } else {
      this.cheered[index] = time;
    }
    const pose = this.poses[index];
    effects.burst(pose?.x ?? x, (pose?.y ?? y) - 30, time, {
      count: 10,
      colours: ["#fff6c8", "#c8f04a", "#7fe0ff"],
      speed: 48,
      lift: 40,
    });
  }

  public actors(art: Picture, shift: Shift) {
    const { view, time, still } = shift;
    const past = Math.min(100, Math.max(0, time - this.last)) / 1000;
    this.last = time;
    this.poses = [
      this.stoker(0, shift),
      this.stoker(1, shift),
      Crew.roper(shift),
      this.carrier(0, shift, past),
      this.carrier(1, shift, past),
      this.runner(shift, past),
    ].map((pose, index) => {
      const since = time - (this.cheered[index] ?? -Infinity);
      return !still && since < JOY * 2
        ? { ...pose, act: "joy", frame: Crew.frame("joy", since) }
        : pose;
    });
    return [
      ...this.poses.map((pose) => ({
        base: pose.y,
        draw: (context: Context) => {
          Crew.draw(context, art, pose, view);
        },
      })),
      ...this.beasts(art, shift, past),
    ];
  }

  private static frame(act: Act, time: number) {
    const { frames, pace } = ACTS[act];
    return Math.floor(time / pace) % frames;
  }

  private static draw(
    context: Context,
    art: Picture,
    { act, frame, x, y, isLeft }: Pose,
    view: View
  ) {
    const left = Math.round(x - view.x);
    const top = Math.round(y - view.y);
    drawShadow(context, left, top, 10, 1);
    if (act === "rope") {
      const end = BEAM - Math.round(view.y);
      context.fillStyle = "#3b1f2a";
      context.fillRect(left - 14, end, 3, top - 37 - end);
      context.fillStyle = "#d9a055";
      context.fillRect(left - 13, end, 1, top - 37 - end);
    }
    context.save();
    context.translate(left, top);
    if (isLeft) {
      context.scale(-1, 1);
    }
    drawFrame(context, art, GOBLIN, frame, ACTS[act].row, -24, -44);
    context.restore();
  }

  /** Everyone jumps while a dragonet is new, and now and then after that. */
  private static cheers(pair: number[], shift: Shift, offset: number) {
    const { popped, slots, time } = shift;
    const isNew = pair.some(
      (index) =>
        slots[index] === "Verified" && time - (popped[index] ?? 0) < JOY * 4
    );
    const isParty =
      slots.every((state) => state === "Verified") &&
      (time + offset) % 4700 < JOY * 2;
    return isNew || isParty;
  }

  /** Stands between two kilns and feeds the one that is at work. */
  private stoker(side: number, shift: Shift): Pose {
    const { slots, time, still, effects } = shift;
    const [x, y] = STOKERS[side] ?? [0, 0];
    const pair = [side * 2, side * 2 + 1];
    const pose = { x, y, isLeft: false };
    const lit = pair.filter((index) => slots[index] === "Running");
    if (lit.length > 0) {
      const turn = Math.floor(time / (ACTS.shovel.pace * 16));
      const kiln = lit[turn % lit.length] ?? 0;
      const isLeft = kiln === pair[0];
      const frame = still ? 4 : Crew.frame("shovel", time);
      if (frame === 5 && this.threw[side] !== frame && !still) {
        const [kilnX, kilnY] = KILNS[kiln] ?? [0, 0];
        effects.burst(kilnX + (isLeft ? 8 : -8), kilnY - 20, time, {
          count: 12,
          colours: ["#fff0a0", "#ffbe3e", "#f0601c"],
          speed: 40,
          lift: 46,
          spread: [5, 3],
        });
      }
      this.threw[side] = frame;
      return { ...pose, act: "shovel", frame, isLeft };
    }
    if (pair.some((index) => slots[index] === "Failed")) {
      // He leans on the shovel and looks at the dead kiln.
      return { ...pose, act: "shovel", frame: 2 };
    }
    if (still) {
      return { ...pose, act: "joy", frame: side === 0 ? 2 : 3 };
    }
    if (Crew.cheers(pair, shift, side * 350)) {
      return { ...pose, act: "joy", frame: Crew.frame("joy", time) };
    }
    if (pair.some((index) => slots[index] === "Waiting")) {
      const frame = Math.floor(time / 420) % 2;
      return { ...pose, act: "shovel", frame, isLeft: side === 0 };
    }
    return { ...pose, act: "tea", frame: Crew.frame("tea", time + side * 700) };
  }

  /** Hangs on the rope until the crucible has tipped. */
  private static roper({ pour, still, time }: Shift): Pose {
    const [x, y] = ROPER;
    const pull = pour >= 1 && pour <= 9 ? Math.min(3, pour) : 0;
    const breath = Math.floor(time / 900) % 2 === 0 ? 0 : 5;
    return {
      act: "rope",
      frame: still || pull > 0 ? Math.max(pull, 1) : breath,
      x,
      y,
      isLeft: true,
    };
  }

  /** Brings coal from the heap to the stoker as long as a kiln burns. */
  private carrier(side: number, shift: Shift, past: number): Pose {
    const { slots, time, still } = shift;
    const path = PATHS[side] ?? { heap: [0, 0], to: 0 };
    const [heapX, y] = path.heap;
    const pair = [side * 2, side * 2 + 1];
    const isBusy =
      !still &&
      pair.some(
        (index) => slots[index] === "Running" || slots[index] === "Waiting"
      );
    const trip = this.trips[side] ?? { x: heapX, isOut: false, since: 0 };
    this.trips[side] = trip;
    const goal = isBusy && trip.isOut ? path.to : heapX;
    const way = still ? 0 : goal - trip.x;
    if (Math.abs(way) > 0.5) {
      trip.x += Math.sign(way) * Math.min(Math.abs(way), STROLL * past);
      trip.since = time;
      const frame = Crew.frame("carry", time);
      return { act: "carry", frame, x: trip.x, y, isLeft: way < 0 };
    }
    const rest = { x: still ? heapX : trip.x, y, isLeft: side === 1 };
    if (isBusy) {
      if (time - trip.since > (trip.isOut ? 500 : 800)) {
        trip.isOut = !trip.isOut;
      }
      return { ...rest, act: "carry", frame: 0 };
    }
    trip.isOut = false;
    const isGlad = !still && Crew.cheers(pair, shift, 900 + side * 350);
    return isGlad
      ? { ...rest, act: "joy", frame: Crew.frame("joy", time) }
      : { ...rest, act: "tea", frame: still ? 1 : Crew.frame("tea", time) };
  }

  /** Drinks tea, until a kiln goes out and he runs for it with a bucket. */
  private runner({ slots, time, still, effects }: Shift, past: number): Pose {
    const [benchX, y] = BENCH;
    const isAlarm = slots[3] === "Failed";
    if (still) {
      return isAlarm
        ? { act: "panic", frame: 2, x: 420, y, isLeft: false }
        : { act: "tea", frame: 1, x: benchX, y, isLeft: true };
    }
    if (isAlarm) {
      const [from, to] = ALARM;
      if (this.runnerX <= from) {
        this.isRunnerLeft = false;
      } else if (this.runnerX >= to) {
        this.isRunnerLeft = true;
      }
    } else {
      this.isRunnerLeft = false;
    }
    if (isAlarm || this.runnerX < benchX) {
      this.runnerX += (this.isRunnerLeft ? -RUN : RUN) * past;
      const frame = Crew.frame("panic", time);
      if (Math.random() < 0.12) {
        const ahead = this.isRunnerLeft ? -14 : 14;
        effects.burst(this.runnerX + ahead, y - 20, time, {
          count: 3,
          colours: ["#9be8ff", "#4fb0e2"],
          speed: 30,
          lift: 40,
        });
      }
      const { runnerX: x, isRunnerLeft: isLeft } = this;
      return { act: "panic", frame, x, y, isLeft };
    }
    this.runnerX = benchX;
    const frame = Crew.frame("tea", time);
    return { act: "tea", frame, x: benchX, y, isLeft: true };
  }

  /** A lava tortoise in the foreground, and ember birds over the roofs. */
  private beasts(art: Picture, { view, time, still }: Shift, past: number) {
    const isTall = view.height > 400;
    const span = view.width + 160;
    const isHidden = still || time - this.startledAt < 1500;
    // It stops when it is touched, and walks on from there.
    this.walked = (this.walked + (isHidden ? 0 : past * 16)) % (span * 1.2);
    const x = Math.round(view.x - 80 + (still ? span * 0.42 : this.walked));
    this.tortoise = isTall ? [x, 1833] : [-200, 0];
    const frame = isHidden ? 6 : Math.floor(time / 180) % 8;
    const flock = (isTall ? [0, 1] : [0]).map((bird) => {
      const way = ((time / 1000 + bird * 0.55) % 13) * 92;
      const birdX = view.x + view.width + 30 - way;
      const birdY =
        (isTall ? 1596 : 1660) + bird * 12 + Math.sin(way / 46 + bird) * 6;
      return { birdX, birdY, wing: Math.floor(time / 85 + bird * 2) % 6 };
    });
    return [
      {
        base: 1833,
        draw: (context: Context) => {
          if (isTall && x < view.x + view.width + 80) {
            drawShadow(context, x - view.x, 1833 - view.y, 25, 3);
            drawFrame(
              context,
              art,
              TORTOISE,
              frame,
              0,
              x - 32 - view.x,
              1833 - 46 - view.y
            );
          }
        },
      },
      {
        base: 1900,
        draw: (context: Context) => {
          for (const { birdX, birdY, wing } of still ? [] : flock) {
            if (birdX < view.x - 40) {
              continue;
            }
            context.save();
            context.translate(
              Math.round(birdX - view.x),
              Math.round(birdY - view.y)
            );
            context.scale(-1, 1);
            drawFrame(context, art, BIRD, wing, 0, -16, -16);
            context.restore();
          }
        },
      },
    ];
  }
}
