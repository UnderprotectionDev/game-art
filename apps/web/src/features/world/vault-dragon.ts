import type { Picture } from "./images";
import type { Context } from "./vault-art";
import { DRAGON } from "./vault-stage";
import type { Stage } from "./vault-stage";

/** Cells of `dragon.webp`. The first five lift the wing step by step. */
const FRAMES = {
  tailLoose: 5,
  tailOut: 6,
  half: 7,
  open: 8,
  look: 9,
  yawnSmall: 10,
  yawnHalf: 11,
  yawnFull: 12,
  drawBack: 13,
  sneeze: 14,
  reach: 15,
  hug: 16,
  yawnWide: 17,
  lift: 18,
  wake: 19,
};
type Frame = keyof typeof FRAMES;

/** Every clip starts and ends at rest; `rank` says what may cut it short. */
const CLIPS = {
  dream: {
    rank: 0,
    frames: [
      ["tailLoose", 170],
      ["tailOut", 240],
      ["tailLoose", 190],
      ["tailOut", 200],
      ["tailLoose", 260],
    ],
  },
  scoop: {
    rank: 1,
    frames: [
      ["reach", 620],
      ["hug", 1700],
      ["reach", 160],
    ],
  },
  yawn: {
    rank: 1,
    frames: [
      ["yawnSmall", 260],
      ["yawnHalf", 170],
      ["yawnWide", 130],
      ["yawnFull", 1000],
      ["yawnWide", 140],
      ["yawnHalf", 170],
      ["yawnSmall", 300],
    ],
  },
  peek: {
    rank: 2,
    frames: [
      ["half", 240],
      ["open", 620],
      ["look", 900],
      ["open", 640],
      ["half", 260],
    ],
  },
  wake: {
    rank: 3,
    frames: [
      ["half", 90],
      ["wake", 1900],
      ["half", 260],
    ],
  },
  sneeze: {
    rank: 4,
    frames: [
      ["lift", 130],
      ["drawBack", 340],
      ["sneeze", 920],
      ["yawnSmall", 280],
    ],
  },
} satisfies Record<string, { rank: number; frames: [Frame, number][] }>;
export type Clip = keyof typeof CLIPS;

/** The fire comes while the head is thrown forward. */
const FIRE = { from: 470, to: 1390 };
/** Wing steps of one slow breath. */
const BREATHS = [0, 1, 2, 3, 4, 3, 2, 1];
const BREATH = 360;
const SETTLE = 45;
const COLUMNS = 7;
const CELL = { width: 368, height: 174, left: 24, top: 24 };
/** The mouth of the sneeze and the resting nose, from the dragon's corner. */
export const MOUTH = { x: 2, y: 126 };
const NOSE = { x: 16, y: 112, reach: 26 };

function lengthOf(clip: Clip) {
  return CLIPS[clip].frames.reduce((sum, [, long]) => sum + long, 0);
}

/** Asleep on the gold, but never quite. */
export class Dragon {
  private clip: { name: Clip; from: number } | null = null;
  private level = 0;
  private breathedAt = 0;

  /** Plays a clip unless something more urgent is under way. */
  public play(name: Clip, time: number) {
    this.end(time);
    if (this.clip && CLIPS[this.clip.name].rank >= CLIPS[name].rank) {
      return false;
    }
    // The wing sinks first, so the body never jumps.
    this.clip = { name, from: time + this.level * SETTLE };
    this.breathedAt = time;
    return true;
  }

  private end(time: number) {
    if (this.clip && time >= this.clip.from + lengthOf(this.clip.name)) {
      this.breathedAt = this.clip.from + lengthOf(this.clip.name);
      this.level = 0;
      this.clip = null;
    }
  }

  public isBusy(time: number) {
    this.end(time);
    return this.clip !== null;
  }

  /** Whether an eye is open and somebody may be seen. */
  public isWatching(time: number) {
    const frame = this.frameAt(time);
    return frame === "open" || frame === "look" || frame === "wake";
  }

  public isBreathingFire(time: number) {
    if (this.clip?.name !== "sneeze") {
      return false;
    }
    const age = time - this.clip.from;
    return age > FIRE.from && age < FIRE.to;
  }

  private frameAt(time: number): Frame | null {
    let age = this.clip ? time - this.clip.from : -1;
    if (!this.clip || age < 0) {
      return null;
    }
    for (const [frame, long] of CLIPS[this.clip.name].frames) {
      if (age < long) {
        return frame;
      }
      age -= long;
    }
    return null;
  }

  private restAt(time: number) {
    if (this.clip) {
      const left = Math.ceil((this.clip.from - time) / SETTLE);
      return Math.max(0, Math.min(this.level, left));
    }
    const step = Math.floor((time - this.breathedAt) / BREATH);
    this.level = BREATHS[Math.max(0, step) % BREATHS.length] ?? 0;
    return this.level;
  }

  public draw(
    context: Context,
    image: Picture,
    stage: Stage,
    { time, still }: { time: number; still: boolean }
  ) {
    this.end(time);
    const frame = still ? "look" : this.frameAt(time);
    const cell = frame === null ? this.restAt(time) : FRAMES[frame];
    const { width, height, left, top } = CELL;
    context.drawImage(
      image,
      (cell % COLUMNS) * width,
      Math.floor(cell / COLUMNS) * height,
      width,
      height,
      stage.dragon.x - left,
      stage.dragon.y - top,
      width,
      height
    );
  }

  public static isNose({ dragon }: Stage, x: number, y: number) {
    return (
      Math.hypot(x - dragon.x - NOSE.x, y - dragon.y - NOSE.y) < NOSE.reach
    );
  }

  public static isOn({ dragon }: Stage, x: number, y: number) {
    const far = x - dragon.x;
    const down = y - dragon.y;
    return far > 0 && far < DRAGON.width && down > 50 - far / 3 && down < 152;
  }
}
