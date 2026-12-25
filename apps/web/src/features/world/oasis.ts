import { change } from "./choices";
import {
  HEART,
  isNarrow,
  placeOf,
  ringOf,
  setReach,
  SIDES,
} from "./court-state";
import type { View } from "./draw";
import type { Effects } from "./effects";
import { loadImage } from "./images";
import type { Picture } from "./images";
import type { Point } from "./route";
import { pool } from "./sun-court";

type Context = CanvasRenderingContext2D;

/** A row of frames in `sands.webp`, standing on its own ground point. */
interface Strip {
  u: number;
  v: number;
  w: number;
  h: number;
  at: Point;
}
const SPHINX: Strip = { u: 0, v: 0, w: 200, h: 170, at: [0, 0] };
const LAKE: Strip = { u: 0, v: 362, w: 210, h: 120, at: [0, 0] };
const PALM: Strip = { u: 840, v: 362, w: 96, h: 112, at: [48, 105] };
const RUIN: Strip = { u: 820, v: 482, w: 96, h: 96, at: [48, 92] };
const CARPETS: Strip = { u: 372, v: 482, w: 112, h: 100, at: [56, 97] };
const FRUITS: Strip = { u: 372, v: 582, w: 112, h: 100, at: [56, 97] };
const CAMEL: Strip = { u: 0, v: 718, w: 80, h: 72, at: [40, 70] };
const CARPET: Strip = { u: 640, v: 758, w: 72, h: 64, at: [36, 32] };
const SITTING: Strip = { u: 820, v: 578, w: 40, h: 40, at: [20, 38] };
const DIVING: Strip = { u: 820, v: 618, w: 40, h: 40, at: [20, 38] };
const FISH: Strip = { u: 0, v: 790, w: 56, h: 48, at: [28, 46] };

interface Prop {
  strip: Strip;
  column: number;
  at: Point;
  /** Half the width of its shade. */
  shade: number;
  /** Swings by itself now and then, and when somebody touches it. */
  isStall?: boolean;
  /** Screens that have a place for it; every one of them when missing. */
  fits?: (view: View) => boolean;
}
/** On a short laptop the panel and the mini map would hide its face. */
function hasSphinx({ height }: View) {
  return height > 270;
}
const PROPS: Prop[] = [
  { strip: RUIN, column: 0, at: [309, 2834], shade: 0 },
  { strip: CARPETS, column: 0, at: [112, 2860], shade: 54, isStall: true },
  { strip: FRUITS, column: 0, at: [199, 2846], shade: 54, isStall: true },
  { strip: PALM, column: 2, at: [44, 2966], shade: 18 },
  { strip: PALM, column: 1, at: [634, 3088], shade: 24 },
  { strip: PALM, column: 0, at: [520, 3186], shade: 18 },
  {
    strip: RUIN,
    column: 2,
    at: [98, 3142],
    shade: 34,
    fits: ({ height }) => height > 368,
  },
  { strip: RUIN, column: 1, at: [424, 3162], shade: 40, fits: hasSphinx },
  {
    strip: RUIN,
    column: 1,
    at: [492, 2958],
    shade: 40,
    fits: (view) => !hasSphinx(view),
  },
];

/** Free sand where the fox comes up and the fish leap. */
const HOLES: Point[] = [
  [436, 2892],
  [84, 2902],
  [190, 3154],
  [140, 2892],
  [232, 3156],
  [172, 2902],
  [362, 3148],
  [448, 2912],
];

/** Everything that passes by does so once in this time. */
const ROUND = 46_000;
const FLIGHT_AT = 2600;
const CARAVAN_AT = 17_000;
const FLIGHT_SPEED = 0.062;
const CARAVAN_SPEED = 0.036;
const DIVE_PACE = 95;
const LEAP_PACE = 95;
const LEAP_WAIT = 6400;
const CALM = 1700;
const DROPS = ["#ffffff", "#a9f3ff", "#38b8d8"];
const COINS = ["#fff6c8", "#ffcf5a", "#e8536f"];
const GRAINS = ["#fbe3a4", "#e8bd6a", "#c98d43"];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const settle = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const isNear = ([ax, ay]: Point, [bx, by]: Point, x: number, y: number) =>
  Math.abs(ax - bx) < x && Math.abs(ay - by) < y;

export interface OasisVisit {
  view: View;
  time: number;
  still: boolean;
  /** World row the map has reached. */
  front: number;
  /** The wizard is at the court. */
  isHere: boolean;
  /** View the sun hand points to. */
  side: number;
  pointer: Point | null;
}

/** Taller screens show the whole sphinx, lower ones its head over the panel. */
const isTall = ({ height }: View) => height > 368;
/** First row of the map while the wizard stands on the court. */
const skyOf = ({ height }: View) => Math.round(3000 - height * 0.62);

function sphinxAt(view: View): Point {
  return [456, skyOf(view) + 64];
}
function lakeAt(view: View): Point {
  const [x, y] = sphinxAt(view);
  return [x + 62, y + 114];
}

/** Row of the map on which the caravan walks, behind the northern views. */
const trailOf = ({ width, height }: View) =>
  HEART[1] - ringOf(width, height).y - 42;
/** Whether a camel fits between the title bar and that row. */
const hasTrail = (view: View) => trailOf(view) - skyOf(view) > 84;

/** Where the visitor's own owl waits: a paw of the sphinx, or the free rim. */
export function owlSpot(view: View): Point {
  if (isNarrow()) {
    // A phone has no free place, so it circles high above the court.
    return [HEART[0] + 40, HEART[1] - 420];
  }
  if (isTall(view)) {
    const [x, y] = sphinxAt(view);
    return [x + 27, y + 139];
  }
  return [HEART[0] - ringOf(view.width, view.height).x - 6, HEART[1] - 76];
}

/** The world round the sun court: who lives there, and who passes through. */
export class Oasis {
  private art: Picture | null = null;
  private last = 0;
  private cameAt: number | null = null;
  /** How far the eyes of the sphinx are open, in frames. */
  private lids = 0;
  private wokenUntil = -Infinity;
  private struckAt = -Infinity;
  private readonly swungAt = new Map<Prop, number>();
  private flight: { x: number; heldUntil: number } | null = null;
  private caravan: { x: number; heldUntil: number } | null = null;
  /** Rounds in which each of the two has set off. */
  private flown = -1;
  private walked = -1;
  private hole = 0;
  private divesAt = -Infinity;
  private nextHole = 0;
  private leap: { at: Point; since: number } | null = null;
  private leapt = 0;

  public load() {
    const load = async () => {
      this.art = await loadImage("sands");
      // A still page paints again only when a store changes.
      change({});
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The sand stays empty.
    load().catch(() => null);
  }

  private static isOutside(view: View) {
    return isNarrow() || view.y + view.height < 2700 || view.y > 3210;
  }

  /** Free sand on this screen: no figure, no panel, no title over it. */
  private static holes(view: View) {
    const ring = ringOf(view.width, view.height);
    return HOLES.filter(([x, y]) => {
      const left = x - view.x;
      const top = y - view.y;
      const isShown =
        left > 22 &&
        left < view.width - 22 &&
        top > 92 &&
        top < view.height - 4 &&
        !(left > view.width - 190 && top > view.height - 170);
      const isTaken = Array.from({ length: SIDES }, (_, side) =>
        placeOf(side, ring)
      ).some(
        ([footX, footY]) =>
          Math.abs(footX - x) < 42 && y > footY - 66 && y - 36 < footY + 27
      );
      const isPerch = isNear([x, y], owlSpot(view), 46, 44);
      return isShown && !isTaken && !isPerch;
    });
  }

  /** Shade on the ground, under everything that stands there. */
  public drawShade(context: Context, { view, front, still }: OasisVisit) {
    if (!this.art || Oasis.isOutside(view)) {
      return;
    }
    const isUp = (y: number) => still || front > y + 60;
    for (const { at, shade, fits } of PROPS) {
      if (shade > 0 && isUp(at[1]) && fits?.(view) !== false) {
        const x = at[0] - view.x + 5;
        const y = at[1] - view.y - 3;
        pool(context, x + 4, y + 1, shade + 5, 7, 0.16);
        pool(context, x, y, shade, 5, 0.26);
      }
    }
    const [x, y] = sphinxAt(view);
    if (hasSphinx(view) && isUp(y + 165)) {
      pool(context, x - view.x + 106, y - view.y + 156, 104, 14, 0.18);
      pool(context, x - view.x + 102, y - view.y + 156, 98, 11, 0.24);
    }
  }

  private static stamp(
    context: Context,
    art: Picture,
    { u, v, w, h, at }: Strip,
    frame: number,
    x: number,
    y: number
  ) {
    context.drawImage(
      art,
      u + frame * w,
      v,
      w,
      h,
      Math.round(x) - at[0],
      Math.round(y) - at[1],
      w,
      h
    );
  }

  /** Moves everybody on by one frame. */
  private follow(visit: OasisVisit, effects: Effects) {
    const { view, time, isHere, still } = visit;
    const past = Math.min(100, Math.max(0, time - this.last));
    this.last = time;
    this.watch(visit, past);
    const { pointer } = visit;
    setReach(pointer !== null && this.find(...pointer, view) !== null);
    if (still) {
      return;
    }
    if (!isHere) {
      this.cameAt = null;
    } else if (this.cameAt === null) {
      this.cameAt = time;
      this.flown = -1;
      this.walked = -1;
      this.leapt = time;
      // The sphinx looks up when the courier lands on its paw.
      this.wokenUntil = time + 3400;
    }
    if (this.cameAt !== null) {
      const since = time - this.cameAt;
      const round = Math.floor(since / ROUND);
      if (since % ROUND > FLIGHT_AT && this.flown < round && !this.flight) {
        this.flown = round;
        this.flight = { x: view.x - 50, heldUntil: 0 };
      }
      if (since % ROUND > CARAVAN_AT && this.walked < round && hasTrail(view)) {
        this.walked = round;
        this.caravan = { x: view.x - 50, heldUntil: 0 };
      }
    }
    const end = view.x + view.width + 60;
    if (this.flight && time > this.flight.heldUntil) {
      this.flight.x += past * FLIGHT_SPEED;
      this.flight = this.flight.x > end ? null : this.flight;
    }
    if (this.caravan && time > this.caravan.heldUntil) {
      this.caravan.x += past * CARAVAN_SPEED;
      this.caravan = this.caravan.x > end + 100 ? null : this.caravan;
    }
    this.play(visit, effects);
  }

  /** The eyes open for a pointer or a view close by. */
  private watch(
    { view, time, still, side, pointer }: OasisVisit,
    past: number
  ) {
    const [x, y] = sphinxAt(view);
    const isClose =
      pointer !== null && isNear(pointer, [x + 100, y + 80], 122, 96);
    const isAwake =
      isClose || side === 2 || side === 3 || time < this.wokenUntil;
    if (still) {
      this.lids = 4;
      return;
    }
    const step = past / 170;
    const goal = isAwake ? 4 : 0;
    this.lids += Math.min(step, Math.max(-step, goal - this.lids));
  }

  /** The fox changes its hole, and a fish leaps out of the sand. */
  private play({ view, time, pointer, isHere }: OasisVisit, effects: Effects) {
    const holes = Oasis.holes(view);
    const home = HOLES.at(this.hole);
    const isDiving = time - this.divesAt < DIVE_PACE * 8;
    if (!isDiving && this.hole !== this.nextHole) {
      this.hole = this.nextHole;
    }
    if (!isDiving && holes.length > 0 && home) {
      const isHome = holes.includes(home);
      if (!isHome) {
        this.hole = HOLES.indexOf(holes.at(0) ?? home);
        this.nextHole = this.hole;
      } else if (this.isStartled(home, view, pointer)) {
        this.dive(time, view, effects);
      }
    }
    if (this.leap && time - this.leap.since > LEAP_PACE * 8) {
      this.leap = null;
    }
    if (isHere && !this.leap && time - this.leapt > LEAP_WAIT) {
      const free = holes.filter((hole) => hole !== HOLES[this.nextHole]);
      const at = free.at(
        Math.floor(time / LEAP_WAIT) % Math.max(1, free.length)
      );
      this.leapt = time;
      if (at) {
        this.jump(at, time, effects);
      }
    }
  }

  /** A hand, or the carpet right over its ears. */
  private isStartled(home: Point, view: View, pointer: Point | null) {
    const head: Point = [home[0], home[1] - 18];
    const isUnder =
      this.flight !== null &&
      isNear([this.flight.x, this.flightRow(view)], head, 34, 60);
    return isUnder || (pointer !== null && isNear(pointer, head, 26, 28));
  }

  private dive(time: number, view: View, effects: Effects) {
    const holes = Oasis.holes(view);
    const home = HOLES.at(this.hole);
    const now = home ? holes.indexOf(home) : -1;
    const next = holes.at((now + 1) % Math.max(1, holes.length));
    if (!next) {
      return;
    }
    this.nextHole = HOLES.indexOf(next);
    this.divesAt = time;
    const [x, y] = home ?? next;
    effects.burst(x + 6, y - 4, time, {
      count: 14,
      colours: GRAINS,
      speed: 40,
      lift: 40,
      life: 560,
      spread: [9, 2],
    });
  }

  private jump(at: Point, time: number, effects: Effects) {
    this.leap = { at, since: time };
    effects.burst(at[0] - 10, at[1] - 3, time, {
      count: 14,
      colours: GRAINS,
      speed: 38,
      lift: 46,
      life: 620,
      spread: [8, 2],
    });
  }

  /** What a point of the map belongs to. */
  private find(x: number, y: number, view: View) {
    const at: Point = [x, y];
    if (
      this.flight &&
      isNear(at, [this.flight.x, this.flightRow(view)], 36, 34)
    ) {
      return "carpet";
    }
    if (this.caravan) {
      const gap = this.caravan.x - x;
      if (gap > -40 && gap < 134 && Math.abs(y + 36 - trailOf(view)) < 38) {
        return "camel";
      }
    }
    const stall = PROPS.find(
      ({ isStall, at: [footX, footY] }) =>
        isStall === true && isNear(at, [footX, footY - 48], 52, 50)
    );
    if (stall) {
      return stall;
    }
    if (!hasSphinx(view)) {
      return null;
    }
    const [lakeX, lakeY] = lakeAt(view);
    if (((x - lakeX - 118) / 92) ** 2 + ((y - lakeY - 70) / 40) ** 2 < 1) {
      return "lake";
    }
    const [sphinxX, sphinxY] = sphinxAt(view);
    return isNear(at, [sphinxX + 98, sphinxY + 84], 92, 80) ? "sphinx" : null;
  }

  /** What a click on the sands does. */
  public poke(
    x: number,
    y: number,
    view: View,
    time: number,
    effects: Effects
  ) {
    if (Oasis.isOutside(view)) {
      return;
    }
    const found = this.find(x, y, view);
    const cheer = (atX: number, atY: number, colours: string[], count = 26) => {
      effects.burst(atX, atY, time, {
        count,
        colours,
        speed: 58,
        lift: 62,
        pull: 190,
        life: 1000,
        size: 3,
        spread: [14, 5],
      });
    };
    if (found === "carpet" && this.flight) {
      this.flight.heldUntil = time + CALM;
      cheer(this.flight.x, this.flightRow(view), COINS);
    } else if (found === "camel" && this.caravan) {
      this.caravan.heldUntil = time + CALM * 0.7;
      cheer(this.caravan.x + 20, trailOf(view) - 58, COINS, 14);
    } else if (found === "lake") {
      effects.ring(x, y, time, "#c9f7ff", 34);
      cheer(x, y, DROPS, 30);
      this.jump([x, y + 4], time, effects);
    } else if (found === "sphinx") {
      const [left, top] = sphinxAt(view);
      this.struckAt = time;
      this.wokenUntil = time + 4200;
      for (const eye of [58, 99]) {
        effects.ring(left + eye, top + 60, time, "#8ff5e0", 30);
      }
      cheer(left + 152, top + 124, GRAINS, 34);
    } else if (typeof found === "object" && found !== null) {
      this.swungAt.set(found, time);
      cheer(found.at[0], found.at[1] - 44, COINS, 20);
    } else {
      this.jump([x, y], time, effects);
    }
  }

  private flightRow(view: View) {
    const x = this.flight?.x ?? 0;
    const low = hasTrail(view) ? 26 : 12;
    return trailOf(view) - low + Math.sin(x / 46) * 11;
  }

  public actors(visit: OasisVisit, effects: Effects) {
    const { art } = this;
    const { view, time, still, front } = visit;
    if (!art || Oasis.isOutside(view)) {
      this.cameAt = null;
      return [];
    }
    this.follow(visit, effects);
    const clock = still ? 0 : time;
    const lift = (base: number) =>
      still ? 0 : Math.round((1 - settle(clamp((front - base) / 70))) * 90);
    const isUp = (base: number) => still || front > base;
    const stand = (
      base: number,
      row: number,
      paint: (context: Context, up: number) => void
    ) => ({
      base,
      draw: (context: Context) => {
        if (isUp(row)) {
          paint(context, lift(row));
        }
      },
    });
    const [sphinxX, sphinxY] = sphinxAt(view);
    const [lakeX, lakeY] = lakeAt(view);
    const ripple = Math.floor(clock / 190) % 4;
    return [
      ...PROPS.filter(({ fits }) => fits?.(view) !== false).map((prop) =>
        stand(prop.at[1], prop.at[1], (context, up) => {
          const frame = prop.isStall === true ? this.swing(prop, visit) : 0;
          Oasis.stamp(
            context,
            art,
            prop.strip,
            prop.column + frame,
            prop.at[0] - view.x,
            prop.at[1] - view.y - up
          );
        })
      ),
      ...(hasSphinx(view)
        ? [
            stand(2920, sphinxY + 165, (context, up) => {
              const x = sphinxX - view.x;
              Oasis.stamp(
                context,
                art,
                SPHINX,
                this.gaze(clock),
                x,
                sphinxY - view.y - up
              );
            }),
            stand(2921, lakeY + 115, (context, up) => {
              const y = lakeY - view.y - up;
              Oasis.stamp(context, art, LAKE, ripple, lakeX - view.x, y);
            }),
          ]
        : []),
      ...this.passers(art, visit),
      ...this.wild(art, visit),
    ];
  }

  private gaze(time: number) {
    if (time - this.struckAt < 1300) {
      return Math.floor(time / 150) % 3 === 0 ? 4 : 5;
    }
    const isBlink = this.lids === 4 && time % 4300 < 130 && time > 0;
    return isBlink ? 2 : Math.round(this.lids);
  }

  /** Lamps and cloth swing in a gust, and when somebody touches the stall. */
  private swing(prop: Prop, { time, still, pointer }: OasisVisit) {
    if (still) {
      return 0;
    }
    const [x, y] = prop.at;
    const isTouched =
      (pointer !== null && isNear(pointer, [x, y - 48], 52, 50)) ||
      time - (this.swungAt.get(prop) ?? -Infinity) < 2200;
    const gust = (time + x * 31) % 7200;
    return isTouched || gust < 190 * 8
      ? Math.floor((isTouched ? time : gust) / (isTouched ? 130 : 190)) % 4
      : 0;
  }

  /** The merchant on his carpet, and the caravan on its long way. */
  private passers(art: Picture, visit: OasisVisit) {
    const { view, time, still } = visit;
    const row = trailOf(view);
    const resting = hasTrail(view) ? { x: 404, heldUntil: 0 } : null;
    const caravan = still ? resting : this.caravan;
    const isHeld = still || time < (caravan?.heldUntil ?? 0);
    const camels = caravan ? [caravan.x, caravan.x - 96] : [];
    return [
      ...camels.map((camel, index) => ({
        base: row - index * 0.1,
        draw: (context: Context) => {
          const frame = isHeld ? 0 : (Math.floor(time / 115) + index * 3) % 8;
          const x = camel - view.x;
          const y = row - view.y;
          pool(context, x + 3, y - 1, 26, 3, 0.3);
          Oasis.stamp(context, art, CAMEL, frame, x, y);
        },
      })),
      ...(this.flight && !still
        ? [
            {
              base: row + 1,
              draw: (context: Context) => {
                const x = (this.flight?.x ?? 0) - view.x;
                const y = this.flightRow(view) - view.y;
                const isHere = time < (this.flight?.heldUntil ?? 0);
                pool(context, x + 6, row - view.y + 22, 24, 3, 0.24);
                const bob = isHere ? Math.sin(time / 90) * 5 : 0;
                const frame = Math.floor(time / (isHere ? 80 : 145)) % 6;
                Oasis.stamp(context, art, CARPET, frame, x, y + bob);
              },
            },
          ]
        : []),
    ];
  }

  private wild(art: Picture, visit: OasisVisit) {
    const { view, time, still } = visit;
    const actors = [];
    const dive = Math.floor((time - this.divesAt) / DIVE_PACE);
    const isDiving = !still && dive >= 0 && dive < 8;
    const isDown = isDiving && dive > 4;
    const holes = Oasis.holes(view);
    const at = still
      ? (holes.at(2) ?? holes.at(0))
      : HOLES.at(isDown ? this.nextHole : this.hole);
    if (at && holes.includes(at)) {
      // The ears turn now and then, there and back.
      const beat = still ? 0 : (time % 3800) / 150;
      const ears = beat < 10 ? Math.round(5 - Math.abs(5 - beat)) : 0;
      const x = at[0] - view.x;
      const y = at[1] - view.y;
      actors.push({
        base: at[1],
        draw: (context: Context) => {
          pool(context, x + 2, y - 1, 14, 2, 0.26);
          Oasis.stamp(
            context,
            art,
            isDiving ? DIVING : SITTING,
            isDiving ? dive : Math.min(5, ears),
            x,
            y
          );
        },
      });
    }
    const { leap } = this;
    if (leap && !still) {
      const age = (time - leap.since) / LEAP_PACE;
      const frame = Math.floor(age);
      actors.push({
        base: leap.at[1] + 1,
        draw: (context: Context) => {
          if (frame < 8) {
            const x = leap.at[0] - view.x - 14 + age * 4;
            Oasis.stamp(context, art, FISH, frame, x, leap.at[1] - view.y);
          }
        },
      });
    }
    return actors;
  }
}
