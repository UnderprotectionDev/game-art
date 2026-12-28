import { drawFrame, loopFrame } from "./vault-art";
import type { Context, Sheet } from "./vault-art";
import type { Stage } from "./vault-stage";

const BAT = { row: 0, frames: 8, pace: 75 };
const SPIDER = { row: 1, frames: 8, pace: 130 };
const TORCH = { row: 2, frames: 8, pace: 105 };
const GHOST = { row: 3, frames: 8, pace: 140 };
/** Torches on the two pillars, from the corner of the hall. */
const TORCHES = [
  [276, 354],
  [471, 354],
] as const;
const FLARE = 1500;
const BATS = [
  { wide: 74, high: 30, pace: 2300, phase: 0, over: 118 },
  { wide: 52, high: 46, pace: 1700, phase: 2.4, over: 168 },
  { wide: 88, high: 22, pace: 2900, phase: 4.1, over: 84 },
];
const BAT_AWAY = 4200;
const GHOST_AWAY = 2600;
const HOLE = [346, 24] as const;
const SCURRY = 2600;

type Point = readonly [x: number, y: number];

export type Critter =
  | { kind: "bat" | "ghost" | "torch"; index: number }
  | { kind: "spider"; index: 0 };

/** The small life of the hall that has nothing to do with the gold. */
export class Critters {
  private readonly pokedAt = {
    bat: BATS.map(() => -1e6),
    ghost: [-1e6, -1e6],
    torch: TORCHES.map(() => -1e6),
    spider: [-1e6],
  };

  private since(kind: Critter["kind"], index: number, time: number) {
    return time - (this.pokedAt[kind][index] ?? -1e6);
  }

  /** Bats circle in the moonlight, clear of the words on both sides. */
  private batAt(stage: Stage, index: number, time: number): Point {
    const { wide, high, pace, phase, over } = BATS[index] ?? BATS[0] ?? {};
    const { hall, quiet, isBeside, width } = stage;
    const turn = time / (pace ?? 1) + (phase ?? 0);
    const from = isBeside ? quiet.textRight + 24 : 40;
    const to = isBeside ? quiet.linksLeft - 24 : width - 40;
    const middle = hall.x + 372 + Math.sin(turn * 0.37) * 40;
    const x = middle + Math.sin(turn) * (wide ?? 0);
    const low = isBeside ? 0 : 200;
    const y = hall.y + low + (over ?? 0) + Math.sin(turn * 2.1) * (high ?? 0);
    const place: Point = [Math.max(from, Math.min(to, x)), Math.max(40, y)];
    const age = this.since("bat", index, time);
    if (age > BAT_AWAY) {
      return place;
    }
    // Up through the hole into the night, and back again.
    const share = Math.min(1, age / 900);
    const back = Math.max(0, (age - BAT_AWAY + 1100) / 1100);
    const away = Math.min(share * share, 1 - back);
    const top: Point = isBeside
      ? [hall.x + HOLE[0], hall.y + HOLE[1]]
      : [width + 30, place[1] - 60];
    return [
      place[0] + (top[0] - place[0]) * away,
      place[1] + (top[1] - place[1]) * away,
    ];
  }

  private static ghostAt(stage: Stage, index: number, time: number): Point {
    const { hall, width, ledge, isBeside } = stage;
    const turn = time / (5200 + index * 1300) + index * 2.6;
    const x = isBeside
      ? hall.x + (index === 0 ? 215 : 545) + Math.sin(turn) * 34
      : width * (index === 0 ? 0.13 : 0.9) + Math.sin(turn) * 12;
    const y = isBeside ? ledge - 14 + index * 22 : hall.y + 330 + index * 40;
    return [x, y + Math.sin(turn * 2.3) * 9];
  }

  private static spiderAt(stage: Stage, time: number, age: number) {
    const from = stage.width - 150;
    const long = 62;
    const span = 15_000;
    // Runs ahead when it was poked, then finds its pace again.
    const rush = age < SCURRY ? Math.sin((age / SCURRY) * Math.PI) * 0.3 : 0;
    const share = ((time / span + rush) % 1) * 2;
    const isBack = share > 1;
    const way = isBack ? 2 - share : share;
    // It stops at both ends and looks around.
    const x = from + Math.min(1, Math.max(0, way * 1.3 - 0.15)) * long;
    return { x, isBack, isStill: way < 0.12 || way > 0.88 };
  }

  /** Whoever is under the pointer. */
  public at(stage: Stage, time: number, x: number, y: number): Critter | null {
    const bat = BATS.findIndex((_, index) => {
      const [left, top] = this.batAt(stage, index, time);
      return Math.hypot(x - left, y - top) < 20;
    });
    if (bat !== -1) {
      return { kind: "bat", index: bat };
    }
    const ghost = [0, 1].findIndex((index) => {
      const [left, top] = Critters.ghostAt(stage, index, time);
      const isHere = this.since("ghost", index, time) > GHOST_AWAY;
      return isHere && Math.hypot(x - left, y - top) < 20;
    });
    if (ghost !== -1) {
      return { kind: "ghost", index: ghost };
    }
    const torch = TORCHES.findIndex(
      ([left, foot]) =>
        Math.abs(x - stage.hall.x - left) < 12 &&
        Math.abs(y - stage.hall.y - foot + 20) < 22
    );
    if (torch !== -1) {
      return { kind: "torch", index: torch };
    }
    if (stage.isBeside) {
      const age = this.since("spider", 0, time);
      const spider = Critters.spiderAt(stage, time, age);
      if (Math.hypot(x - spider.x, y - stage.ledge + 12) < 18) {
        return { kind: "spider", index: 0 };
      }
    }
    return null;
  }

  /** Startles it and tells where, so sparks can fly. */
  public poke(stage: Stage, time: number, { kind, index }: Critter): Point {
    const place = this.placeOf(stage, time, kind, index);
    if (this.since(kind, index, time) > GHOST_AWAY) {
      this.pokedAt[kind][index] = time;
    }
    return place;
  }

  private placeOf(
    stage: Stage,
    time: number,
    kind: Critter["kind"],
    index: number
  ): Point {
    if (kind === "bat") {
      return this.batAt(stage, index, time);
    }
    if (kind === "ghost") {
      return Critters.ghostAt(stage, index, time);
    }
    if (kind === "torch") {
      const [x, foot] = TORCHES[index] ?? [0, 0];
      return [stage.hall.x + x, stage.hall.y + foot - 28];
    }
    const age = this.since("spider", 0, time);
    return [Critters.spiderAt(stage, time, age).x, stage.ledge - 22];
  }

  public draw(context: Context, sheet: Sheet, stage: Stage, time: number) {
    const { hall, ledge, isBeside } = stage;
    for (const [index, [x, foot]] of TORCHES.entries()) {
      const age = this.since("torch", index, time);
      // A poked torch roars: the tallest flames, twice as fast.
      const column =
        age < FLARE
          ? 2 + loopFrame(age, 55, 4)
          : loopFrame(time + index * 390, TORCH.pace, TORCH.frames);
      drawFrame(context, sheet, {
        column,
        row: TORCH.row,
        x: hall.x + x,
        foot: hall.y + foot,
        isFlipped: index === 1,
      });
    }
    if (isBeside) {
      const age = this.since("spider", 0, time);
      const { x, isBack, isStill } = Critters.spiderAt(stage, time, age);
      const pace = age < SCURRY ? 50 : SPIDER.pace;
      drawFrame(context, sheet, {
        column: isStill ? 0 : loopFrame(time, pace, SPIDER.frames),
        row: SPIDER.row,
        x,
        foot: ledge + 4,
        isFlipped: !isBack,
      });
    }
    for (const index of [0, 1]) {
      const age = this.since("ghost", index, time);
      // Gone in a blink, and back the same way.
      const isBlink = age < 420 || (age > GHOST_AWAY - 420 && age < GHOST_AWAY);
      const isSeen = isBlink ? age % 140 < 70 : age >= GHOST_AWAY;
      if (isSeen) {
        const [x, y] = Critters.ghostAt(stage, index, time);
        drawFrame(context, sheet, {
          column: loopFrame(time + index * 500, GHOST.pace, GHOST.frames),
          row: GHOST.row,
          x,
          foot: y + 21,
          isFlipped: index === 1,
        });
      }
    }
    for (const index of BATS.keys()) {
      const [x, y] = this.batAt(stage, index, time);
      const age = this.since("bat", index, time);
      const isAway = age > 900 && age < BAT_AWAY - 1100;
      if (!isAway) {
        const pace = age < BAT_AWAY ? 45 : BAT.pace;
        const column = loopFrame(time + index * 210, pace, BAT.frames);
        drawFrame(context, sheet, { column, row: BAT.row, x, foot: y + 21 });
      }
    }
  }
}
