import { noise } from "./draw";
import type { View } from "./draw";
import type { Picture } from "./images";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

/** The entrance of the village, where the painter's cart tipped over. */
const PAINTS = [
  "#e8418f",
  "#25c4c0",
  "#ffc83a",
  "#8f5be8",
  "#ff7a5c",
  "#5fc552",
];
/** Middle of every puddle on the cobbles, in the order of `PAINTS`. */
export const PUDDLES: Point[] = [
  [262, 800],
  [306, 814],
  [272, 838],
  [326, 842],
  [296, 868],
  [350, 822],
];
const CELL = { w: 48, h: 40, foot: 36 };
const ROWS = 6;
const Act = { walk: 0, run: 1, down: 2, up: 3, sit: 4, play: 5 } as const;
/** Rows of the map the cats keep to. */
const RANGE = { top: 712, bottom: 1470 };
/** A step leaves a print this often, in art pixels. */
const STRIDE = 11;
const PRINT_LIFE = 16_000;
const LIMIT = 260;
/** A pointer that rests longer than this no longer interests a cat. */
const BORED = 3600;

interface Print {
  x: number;
  y: number;
  /** Eighth of a turn, clockwise from the north. */
  turn: number;
  paint: number;
  born: number;
}

interface Cat {
  x: number;
  y: number;
  goal: Point;
  act: number;
  isLeft: boolean;
  /** Paint on the paws, and the steps it still lasts. */
  paint: number;
  wet: number;
  walked: number;
  /** Where its walk cycle is. */
  phase: number;
  /** When it looks for something new to do. */
  until: number;
  since: number;
}

const eighth = (dx: number, dy: number) =>
  (Math.round(Math.atan2(dx, -dy) / (Math.PI / 4)) + 8) % 8;

/** The village cats: they walked through the paint and hunt the pointer. */
export class Cats {
  private readonly cats: Cat[];
  private readonly trail: Print[] = [];
  private readonly roadAt: (y: number) => number;
  private prints: Print[] = [];
  private last = 0;
  private prey: Point | null = null;
  private spottedAt = -Infinity;

  public constructor(roadAt: (y: number) => number) {
    this.roadAt = roadAt;
    this.cats = [
      [306, 900, 0],
      [262, 868, 1],
      [340, 884, 3],
    ].map(([x = 0, y = 0, paint = 0], index) => ({
      x,
      y,
      goal: [x, y],
      act: Act.sit,
      isLeft: index === 2,
      paint,
      wet: 60,
      walked: 0,
      phase: index * 3,
      until: 0,
      since: 0,
    }));
    // The way they took last night leads down the lane to the owls.
    for (let step = 0; step < 66; step += 1) {
      const y = 868 + step * 8.4;
      const x = roadAt(y) + Math.sin(step / 7) * 26 + (step % 2) * 7 - 3;
      this.trail.push({
        x,
        y,
        turn: eighth(Math.cos(step / 7) * 3, 8),
        paint: Math.floor(step / 11) % PAINTS.length,
        born: 0,
      });
    }
  }

  /** Follows the pointer on the map; `null` leaves the cats to themselves. */
  public watch(at: Point | null, time: number) {
    if (!at || at[1] < RANGE.top - 40 || at[1] > RANGE.bottom) {
      this.prey = null;
      return;
    }
    const isNew =
      !this.prey || Math.hypot(at[0] - this.prey[0], at[1] - this.prey[1]) > 3;
    if (isNew) {
      this.spottedAt = time;
    }
    this.prey = at;
  }

  /** The cat under a point, which purrs when it is stroked. */
  public stroke(x: number, y: number, time: number) {
    const cat = this.cats.find(
      (one) => Math.abs(one.x - x) < 22 && y < one.y + 6 && y > one.y - 34
    );
    if (!cat) {
      return null;
    }
    cat.act = Act.sit;
    cat.since = time;
    cat.until = time + 2400;
    cat.goal = [cat.x, cat.y];
    return [cat.x, cat.y - 34] as Point;
  }

  private keepIn([x, y]: Point): Point {
    const row = Math.min(RANGE.bottom, Math.max(RANGE.top, y));
    const road = this.roadAt(row);
    return [Math.min(road + 96, Math.max(road - 92, x)), row];
  }

  /** A goal of its own: more paint, or a stroll along the lane. */
  private wander(cat: Cat, index: number, time: number): Point {
    const dice = noise(Math.floor(time / 700), index + 5);
    if (cat.wet < 12) {
      return PUDDLES[Math.floor(dice * PUDDLES.length)] ?? [cat.x, cat.y];
    }
    const y = 850 + noise(Math.floor(time / 900), index + 40) * 250;
    return this.keepIn([this.roadAt(y) + (dice - 0.5) * 150, y]);
  }

  private think(cat: Cat, index: number, time: number) {
    const isHunting = this.prey !== null && time - this.spottedAt < BORED;
    if (isHunting && this.prey) {
      const angle = (index * Math.PI * 2) / 3 + 0.6;
      cat.goal = this.keepIn([
        this.prey[0] + Math.cos(angle) * 26,
        this.prey[1] + 10 + Math.sin(angle) * 14,
      ]);
      return true;
    }
    if (time > cat.until && cat.act !== Act.walk) {
      cat.goal = this.wander(cat, index, time);
    }
    return false;
  }

  private move(cat: Cat, index: number, time: number, past: number) {
    const isHunting = this.think(cat, index, time);
    const dx = cat.goal[0] - cat.x;
    const dy = cat.goal[1] - cat.y;
    const gap = Math.hypot(dx, dy);
    if (gap < 5) {
      if (cat.act !== Act.sit && cat.act !== Act.play) {
        cat.act = isHunting ? Act.play : Act.sit;
        cat.since = time;
        cat.until = time + 1800 + noise(index, Math.floor(time)) * 3200;
      } else if (cat.act === Act.play && !isHunting) {
        cat.act = Act.sit;
      }
      return;
    }
    if (time < cat.until && cat.act === Act.sit && !isHunting) {
      return;
    }
    const isFast = isHunting && gap > 46;
    const pace = (isFast ? 128 + index * 14 : 40 + index * 5) * (past / 1000);
    const step = Math.min(gap, pace);
    cat.x += (dx / gap) * step;
    cat.y += (dy / gap) * step;
    cat.phase += step / (isFast ? 8 : 4.2);
    if (Math.abs(dx) > 3) {
      cat.isLeft = dx < 0;
    }
    if (isFast) {
      cat.act = Act.run;
    } else if (Math.abs(dy) > Math.abs(dx) * 1.3) {
      cat.act = dy > 0 ? Act.down : Act.up;
    } else {
      cat.act = Act.walk;
    }
    this.tread(cat, step, eighth(dx, dy), time);
  }

  /** Paws pick up paint in a puddle and leave it on the way. */
  private tread(cat: Cat, step: number, turn: number, time: number) {
    const puddle = PUDDLES.findIndex(
      ([x, y]) => Math.abs(x - cat.x) < 30 && Math.abs(y - cat.y) < 13
    );
    if (puddle !== -1) {
      cat.paint = puddle;
      cat.wet = 74;
      return;
    }
    cat.walked += step;
    if (cat.walked < STRIDE || cat.wet <= 0) {
      return;
    }
    cat.walked = 0;
    cat.wet -= 1;
    const side = cat.wet % 2 === 0 ? 3 : -3;
    const angle = (turn * Math.PI) / 4;
    this.prints.push({
      x: cat.x + Math.cos(angle) * side,
      y: cat.y + Math.sin(angle) * side,
      turn,
      paint: cat.paint,
      born: time,
    });
    if (this.prints.length > LIMIT) {
      this.prints.shift();
    }
  }

  public step(time: number, view: View) {
    const past = Math.min(60, Math.max(0, time - this.last));
    this.last = time;
    if (view.y > RANGE.bottom || view.y + view.height < RANGE.top) {
      return;
    }
    for (const [index, cat] of this.cats.entries()) {
      this.move(cat, index, time, past);
    }
    this.prints = this.prints.filter(({ born }) => time - born < PRINT_LIFE);
  }

  /** The prints lie on the ground, under everything that stands. */
  public drawPrints(context: Context, paws: Picture, view: View, time: number) {
    for (const print of [...this.trail, ...this.prints]) {
      const x = Math.round(print.x - view.x) - 4;
      const y = Math.round(print.y - view.y) - 4;
      if (y < -8 || y > view.height) {
        continue;
      }
      const left = print.born === 0 ? 1 : 1 - (time - print.born) / PRINT_LIFE;
      // Old prints wear off in steps, like everything drawn here.
      context.globalAlpha = Math.min(0.9, Math.ceil(left * 8) / 5);
      context.drawImage(
        paws,
        print.turn * 8,
        print.paint * 8,
        8,
        8,
        x,
        y,
        8,
        8
      );
    }
    context.globalAlpha = 1;
  }

  /** Every cat with its baseline, so it walks behind and in front of things. */
  public actors(sheet: Picture, view: View, time: number, still: boolean) {
    return this.cats.map((cat, index) => {
      const { act } = cat;
      const isClock = act === Act.sit || act === Act.play;
      const clock = isClock ? (time - cat.since) / 130 + index * 2 : cat.phase;
      const frame = still ? 0 : Math.floor(clock) % 8;
      return {
        base: cat.y,
        draw: (context: Context) => {
          const x = Math.round(cat.x - view.x);
          const y = Math.round(cat.y - view.y);
          context.save();
          context.translate(x, y);
          context.fillStyle = "rgba(20, 20, 40, 0.3)";
          context.fillRect(-13, -1, 26, 3);
          if (cat.isLeft && act !== Act.down && act !== Act.up) {
            context.scale(-1, 1);
          }
          context.drawImage(
            sheet,
            frame * CELL.w,
            (index * ROWS + act) * CELL.h,
            CELL.w,
            CELL.h,
            -CELL.w / 2,
            -CELL.foot,
            CELL.w,
            CELL.h
          );
          context.restore();
        },
      };
    });
  }
}

/** One row of paw prints for every paint; eight ways a print can point. */
export function paintPaws(spill: Picture) {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = PAINTS.length * 8;
  const context = canvas.getContext("2d");
  if (!context) {
    return canvas;
  }
  for (const [row, paint] of PAINTS.entries()) {
    context.drawImage(spill, 0, 0, 64, 8, 0, row * 8, 64, 8);
    context.save();
    // Only this row: the rows above are already painted.
    context.beginPath();
    context.rect(0, row * 8, 64, 8);
    context.clip();
    context.globalCompositeOperation = "source-in";
    context.fillStyle = paint;
    context.fillRect(0, row * 8, 64, 8);
    context.restore();
  }
  return canvas;
}
