import { change } from "./choices";
import {
  court,
  figureAt,
  HEART,
  lastTouch,
  placeOf,
  ringOf,
  SIDES,
  toward,
  WRONG,
} from "./court-state";
import type { Ring } from "./court-state";
import { disc, drawCell } from "./draw";
import type { View } from "./draw";
import type { Effects } from "./effects";
import { loadImage } from "./images";
import type { Picture } from "./images";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

/** Pieces of `sands.webp`. */
const COURT = { u: 0, v: 482, w: 372, h: 236, at: [186, 118] };
const TABLE = { v: 270, w: 140, h: 92, at: [70, 37] };
const PLINTH = { u: 640, v: 718, w: 60, h: 40, at: [30, 11] };
const WHIRL = { v: 170, w: 88, h: 100, at: [44, 89], frames: 12, swap: 6 };
/** Rows of the map whose old paving goes back to bare sand. */
const FLOOR = { v: 840, top: 2758, w: 640, h: 425 };

const HERO = 80;
/** Row of `hero.webp` with the eight standing views. */
const STANDING = 5;
/** The view that, mirrored, holds the staff in the wrong hand. */
const TWIN = 3;

/** Time the hand rests on a view when nobody turns it. */
const PACE = 1500;
/** Time the light needs along a ray. */
const RUN = 260;
const HOP = 340;
/** The tour goes on this long after the visitor's last touch. */
const REST = 7000;
const WHIRL_PACE = 84;
const WAVE_STEP = 95;
const WAVE_GLOW = 1100;
const FLICKER = 140;
const RISE_TIME = 340;
const SAND = ["#fbe3a4", "#e8bd6a", "#c98d43"];
const GLINT = ["#ffffff", "#c9fff0", "#5fe6cf", "#1fb5ab"];

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export interface CourtVisit {
  view: View;
  time: number;
  still: boolean;
  /** How far the scroll has set up the ring. */
  dial: number;
  isTurned: boolean;
  /** View the visitor holds. */
  facing: number | null;
  pointer: Point | null;
}

/** Steps between two views round the ring, the short way. */
function apart(a: number, b: number) {
  const gap = Math.abs(a - b) % SIDES;
  return Math.min(gap, SIDES - gap);
}

/** A flat ellipse in whole pixels: the shade under what stands. */
export function pool(
  context: Context,
  x: number,
  y: number,
  half: number,
  tall: number,
  strength: number
) {
  context.fillStyle = `rgba(74, 36, 22, ${strength})`;
  for (let row = -tall; row <= tall; row += 1) {
    const run = Math.round(half * Math.sqrt(1 - (row / (tall + 1)) ** 2));
    context.fillRect(Math.round(x) - run, Math.round(y) + row, run * 2, 1);
  }
}

/**
 * The court of the sun clock: eight views on their plinths, the hand that goes
 * round them, and the twister in which a single view is drawn again.
 */
export class SunCourt {
  private art: Picture | null = null;
  private floor: Picture | null = null;
  private last = 0;
  private readonly raised = Array.from({ length: SIDES }, () => 0);
  private side = 0;
  private turnedAt = -Infinity;
  /** The staff as it is drawn, which follows the choice after the twister. */
  private isFixed = false;
  private whirl: { at: number; isFixing: boolean } | null = null;
  private waveAt = -Infinity;
  private cheered = SIDES;

  public load(ground: Picture) {
    const load = async () => {
      const art = await loadImage("sands");
      const canvas = document.createElement("canvas");
      canvas.width = FLOOR.w;
      canvas.height = FLOOR.h;
      const context = canvas.getContext("2d");
      if (context) {
        context.drawImage(art, 0, -FLOOR.v);
        context.globalCompositeOperation = "source-in";
        context.drawImage(ground, 0, -FLOOR.top);
        this.floor = canvas;
      }
      this.art = art;
      // A still page paints again only when a store changes.
      change({});
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The court stays bare paving.
    load().catch(() => null);
  }

  public static isOutside(view: View) {
    return (
      view.y + view.height < FLOOR.top - 20 ||
      view.y > FLOOR.top + FLOOR.h + 120
    );
  }

  /** The view the wizard in the middle holds; he too watches the twister. */
  public get facing() {
    return this.whirl ? WRONG : this.side;
  }

  private point(side: number, time: number) {
    if (side !== this.side) {
      this.side = side;
      this.turnedAt = time;
    }
  }

  /** Moves the clock of the court on, whether or not it is on screen. */
  public follow(visit: CourtVisit, effects: Effects) {
    const { time, still, dial, isTurned, facing } = visit;
    const past = Math.min(100, Math.max(0, time - this.last));
    this.last = time;
    const isAway = dial === 0;
    if (still || isAway) {
      this.whirl = null;
      this.isFixed = isTurned;
      this.waveAt = -Infinity;
      this.side = facing ?? 0;
      this.turnedAt = still ? -Infinity : time;
    } else {
      this.redraw(visit, effects);
      this.tour(visit);
    }
    this.raise(visit, past, effects);
    const next = {
      view: this.side,
      isDrawing: this.isFixed !== isTurned,
    };
    const { state } = court;
    if (state.view !== next.view || state.isDrawing !== next.isDrawing) {
      court.setState(() => next);
    }
  }

  /** Plinths come up out of the paving, and sink again as he walks on. */
  private raise(
    { view, dial, still, time }: CourtVisit,
    past: number,
    effects: Effects
  ) {
    const ring = ringOf(view.width, view.height);
    for (let index = 0; index < SIDES; index += 1) {
      const isUp = still ? dial > 0 : dial * 14 > index + 0.4;
      const now = this.raised[index] ?? 0;
      const step = still ? 1 : past / RISE_TIME;
      const next = clamp(now + (isUp ? step : -step));
      this.raised[index] = next;
      if (now === 0 && next > 0 && !still) {
        const [x, y] = placeOf(index, ring);
        effects.burst(x, y + 22, time, {
          count: 16,
          colours: SAND,
          speed: 44,
          lift: 26,
          life: 620,
          spread: [22, 4],
        });
      }
    }
  }

  /** The hand goes round by itself until the visitor turns it. */
  private tour({ time, dial, facing }: CourtVisit) {
    if (facing !== null) {
      this.point(facing, time);
      if (!this.whirl && time - lastTouch() > REST) {
        change({ facing: null });
      }
      return;
    }
    if (this.whirl) {
      this.point(WRONG, time);
    } else if (dial * 14 < SIDES) {
      // It counts the views in as they come up.
      this.point(Math.min(SIDES - 1, Math.floor(dial * 14)), time);
    } else if (time - this.turnedAt > PACE && time - this.waveAt > 1400) {
      this.point((this.side + 1) % SIDES, time);
    }
  }

  /** The twister hides one figure, and leaves the other staff behind. */
  private redraw({ time, isTurned, view }: CourtVisit, effects: Effects) {
    if (this.whirl === null) {
      if (this.isFixed !== isTurned) {
        this.whirl = { at: time, isFixing: isTurned };
      }
      this.cheer(time, view, effects);
      return;
    }
    const { at, isFixing } = this.whirl;
    const frame = Math.floor((time - at) / WHIRL_PACE);
    const [x, y] = placeOf(WRONG, ringOf(view.width, view.height));
    if (frame >= WHIRL.swap && this.isFixed !== isFixing) {
      this.isFixed = isFixing;
      effects.burst(x, y - 30, time, {
        count: 34,
        colours: isFixing ? ["#fff6c8", "#ffcf5a", "#7ff0d8"] : SAND,
        speed: 84,
        lift: 40,
        life: 900,
        spread: [20, 26],
      });
    }
    if (frame >= WHIRL.frames) {
      this.whirl = null;
      this.turnedAt = time;
      if (isFixing) {
        this.waveAt = time;
        this.cheered = 0;
      } else {
        effects.shake(time, 130);
      }
    }
  }

  /** The wave of light, both ways round from the view that came back. */
  private cheer(time: number, view: View, effects: Effects) {
    const reached = Math.floor((time - this.waveAt) / WAVE_STEP);
    const ring = ringOf(view.width, view.height);
    while (this.cheered <= SIDES / 2 && this.cheered <= reached) {
      for (let index = 0; index < SIDES; index += 1) {
        if (apart(index, WRONG) === this.cheered) {
          const [x, y] = placeOf(index, ring);
          effects.ring(x, y + 12, time, "#7ff0d8", 34);
          effects.burst(x, y + 6, time, {
            count: 9,
            colours: GLINT,
            speed: 34,
            lift: 54,
            pull: 40,
            life: 800,
            spread: [18, 4],
          });
        }
      }
      this.cheered += 1;
    }
  }

  /** Bare sand, the mosaic, the turntable and the light on its ray. */
  public drawFloor(context: Context, visit: CourtVisit) {
    const { art, floor } = this;
    const { view, time, still, dial } = visit;
    if (!art || !floor || SunCourt.isOutside(view)) {
      return;
    }
    context.drawImage(floor, -view.x, FLOOR.top - view.y);
    const x = HEART[0] - view.x;
    const y = HEART[1] - view.y;
    pool(context, x + 5, y + 5, 187, 117, 0.16);
    pool(context, x + 3, y + 3, 186, 117, 0.26);
    const { u, v, w, h, at } = COURT;
    context.drawImage(art, u, v, w, h, x - 186, y - (at[1] ?? 0), w, h);
    const [pivotX = 0, pivotY = 0] = TABLE.at;
    pool(context, x + 5, y + 14, 72, 38, 0.24);
    context.drawImage(
      art,
      this.side * TABLE.w,
      TABLE.v,
      TABLE.w,
      TABLE.h,
      x - pivotX - 1,
      y - pivotY - 5,
      TABLE.w,
      TABLE.h
    );
    const ring = ringOf(view.width, view.height);
    if (dial > 0 && !still) {
      this.drawRay(context, view, ring, time);
    }
    for (const [index, share] of this.raised.entries()) {
      if (share > 0.5) {
        const [footX, footY] = placeOf(index, ring);
        pool(context, footX - view.x + 4, footY - view.y + 23, 30, 6, 0.3);
      }
    }
  }

  /** A comet along the ray; while a view is held it runs again and again. */
  private drawRay(context: Context, view: View, ring: Ring, time: number) {
    const age = time - this.turnedAt;
    const run = age < RUN ? age / RUN : ((age - RUN) % 900) / 520 - 0.3;
    const [toX, toY] = placeOf(this.side, ring);
    const isFirst = age < RUN;
    // A turquoise rim first, then the bright core on top of it.
    for (const [rim, colour] of [
      [2.4, "#1fb5ab"],
      [1, "#8ff5e0"],
      [0, "#ffffff"],
    ] as const) {
      context.fillStyle = colour;
      const length = rim === 0 ? 3 : 9;
      for (let tail = length; tail >= 0; tail -= 1) {
        const t = run - tail * 0.05;
        if (t < 0 || t > 1) {
          continue;
        }
        const share = 0.46 + t * 0.42;
        const x = HEART[0] + (toX - HEART[0]) * share - view.x;
        const y = HEART[1] + (toY + 12 - HEART[1]) * share - view.y;
        const thick = (isFirst ? 3.4 : 2) - tail * 0.34 + rim;
        if (thick >= 1) {
          disc(context, x, y, thick);
        }
      }
    }
  }

  private isLit(index: number, { time, still, pointer, view }: CourtVisit) {
    if (index === this.side && (still || time - this.turnedAt > RUN)) {
      return true;
    }
    const since = time - this.waveAt - apart(index, WRONG) * WAVE_STEP;
    if (since > 0 && since < WAVE_GLOW) {
      return true;
    }
    return (
      pointer !== null &&
      figureAt(...pointer, ringOf(view.width, view.height)) === index
    );
  }

  /** Art pixels a figure is off its plinth right now. */
  private hop(index: number, time: number) {
    const starts = [
      index === this.side ? this.turnedAt + RUN : -Infinity,
      this.waveAt + apart(index, WRONG) * WAVE_STEP,
    ];
    let lift = 0;
    for (const start of starts) {
      const t = (time - start) / HOP;
      if (t > 0 && t < 1) {
        lift = Math.max(lift, Math.sin(t * Math.PI) * 9);
      }
    }
    return Math.round(lift);
  }

  public actors(visit: CourtVisit, hero: Picture) {
    const { art } = this;
    const { view } = visit;
    if (!art || SunCourt.isOutside(view)) {
      return [];
    }
    const ring = ringOf(view.width, view.height);
    return this.raised.flatMap((share, index) => {
      if (share === 0) {
        return [];
      }
      const at = placeOf(index, ring);
      return [
        {
          base: at[1],
          draw: (context: Context) => {
            this.drawFigure(context, art, hero, visit, index, at);
          },
        },
      ];
    });
  }

  private drawFigure(
    context: Context,
    art: Picture,
    hero: Picture,
    visit: CourtVisit,
    index: number,
    at: Point
  ) {
    const { view, time, still } = visit;
    const share = this.raised[index] ?? 0;
    const x = at[0] - view.x;
    const y = at[1] - view.y;
    const sunk = Math.round((1 - share) ** 2 * 100);
    context.save();
    if (sunk > 0) {
      context.beginPath();
      context.rect(x - 50, y - 120, 100, 120 + 27);
      context.clip();
    }
    const isWrong = index === WRONG && !this.isFixed;
    const flicker = still ? 2 : Math.floor(time / FLICKER) % 4;
    const lit = this.isLit(index, visit) ? 1 + flicker : 0;
    const [plinthX = 0, plinthY = 0] = PLINTH.at;
    context.drawImage(
      art,
      PLINTH.u + (isWrong ? 5 + flicker : lit) * PLINTH.w,
      PLINTH.v,
      PLINTH.w,
      PLINTH.h,
      x - plinthX,
      y - plinthY + sunk,
      PLINTH.w,
      PLINTH.h
    );
    context.fillStyle = "rgba(74, 36, 22, 0.34)";
    context.fillRect(x - 17, y - 2 + sunk, 36, 4);
    // While one of them is redrawn, the others turn round to watch.
    const eyes = toward(at, placeOf(WRONG, ringOf(view.width, view.height)));
    const isWatching = this.whirl !== null && index !== WRONG;
    const lift = still ? 0 : this.hop(index, time);
    if (isWrong) {
      context.translate(x * 2, 0);
      context.scale(-1, 1);
    }
    let column = isWatching ? eyes : index;
    if (isWrong) {
      column = TWIN;
    }
    drawCell(
      context,
      hero,
      HERO,
      column,
      STANDING,
      x - 40,
      y - 72 + sunk - lift
    );
    context.restore();
    if (index === WRONG && this.whirl) {
      const frame = Math.floor((time - this.whirl.at) / WHIRL_PACE);
      const [footX = 0, footY = 0] = WHIRL.at;
      context.drawImage(
        art,
        Math.min(WHIRL.frames - 1, frame) * WHIRL.w,
        WHIRL.v,
        WHIRL.w,
        WHIRL.h,
        x - footX,
        y - footY + 3,
        WHIRL.w,
        WHIRL.h
      );
    }
  }
}
