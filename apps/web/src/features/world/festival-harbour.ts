import type { Effects } from "./effects";
import { BALLOONS, FROZEN, isOn, ISLES, stamp, tick } from "./festival-art";
import { mix, mooring, smooth } from "./festival-course";
import type { Layout } from "./festival-course";
import type { Picture } from "./images";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

/** What every part of the festival has to know of one frame. */
export interface Moment {
  layout: Layout;
  progress: number;
  /** Moorings passed so far. */
  passed: number;
  time: number;
  /** Milliseconds since the last frame. */
  past: number;
  /** Share of the way the scroll went since then. */
  scrolled: number;
  still: boolean;
  pointer: Point | null;
  effects: Effects;
}

/** The islands and balloons in the order in which the visitor meets them. */
const FLEET = [
  { kind: "isle", art: 0 },
  { kind: "balloon", art: 0 },
  { kind: "isle", art: 1 },
  { kind: "balloon", art: 1 },
  { kind: "isle", art: 2 },
  { kind: "balloon", art: 2 },
  { kind: "isle", art: 3 },
  { kind: "balloon", art: 0 },
] as const;
const MILL = 0;

/** What a clip asks of the harbour. */
export interface Wish {
  /** Berth that comes to the owl; `null` only clears the way. */
  berth: number | null;
  meet: Point;
  /** What the one picture without motion shows as already done. */
  still?: "letter" | "frost";
}

interface Berth {
  at: Point;
  /** 0 at its mooring, 1 at the place it was asked to. */
  called: number;
  meet: Point;
  /** 1 once it has moved aside, out of the picture. */
  gone: number;
  /** The side it leaves on; it keeps to that until it is back. */
  exit: number;
  /** 1 once it has sunk to let the dragon pass over it. */
  bowed: number;
  low: number;
  /** A push of the pointer, on a spring. */
  push: Point;
  speed: Point;
  /** Runs the drawing; faster for a while after a click. */
  clock: number;
  busyUntil: number;
  caughtAt: number;
  /** Holds up its letter in the picture without motion. */
  isGlad: boolean;
}

const CONFETTI = ["#ffd65a", "#ff7aa8", "#8fe4ff", "#ffffff", "#9be08a"];
/** What each island gives when it is touched. */
const GIFTS = [
  { colours: ["#f5cc04", "#e67d00", "#cc3009"], pull: 60, lift: 20 },
  { colours: ["#ffffff", "#c3f3ff", "#ffe08a"], pull: 40, lift: 60 },
  { colours: ["#ffd65a", "#fff6c8", "#ff8a4a"], pull: 150, lift: 80 },
  { colours: ["#fff0a0", "#b8f0ec", "#f9c4ff"], pull: -40, lift: 10 },
];
const HOLD = 2600;
/** Half the dragon and half an island, with time to sink. */
const SHADOW = 245;
/** Below this height the dragon cannot pass over anybody. */
const LOW = 330;

/** A share that grows while something is on, and shrinks when it is not. */
const ease = (
  value: number,
  isGrowing: boolean,
  span: number,
  { past, still }: Moment
) =>
  still
    ? Number(isGrowing)
    : Math.min(1, Math.max(0, value + past / (isGrowing ? span : -span)));

export class Harbour {
  private readonly berths: Berth[] = FLEET.map((_, index) => ({
    at: [-200, 0],
    called: 0,
    meet: [0, 0],
    gone: 0,
    exit: 0,
    bowed: 0,
    low: 0,
    push: [0, 0],
    speed: [0, 0],
    clock: index * 700,
    busyUntil: 0,
    caughtAt: -Infinity,
    isGlad: false,
  }));
  /** 0 the waterfall runs, 1 it is solid. */
  private frost = 0;
  private frozenAt = -Infinity;

  /** The balloon that comes next, or the island nearest to the owl. */
  public static next(kind: "balloon" | "isle", passed: number) {
    const aim = passed + (kind === "balloon" ? 0.9 : 0.5);
    let best = 0;
    for (const [index, berth] of FLEET.entries()) {
      const isNearer =
        Math.abs(index - aim) < Math.abs(best - aim) ||
        FLEET[best]?.kind !== kind;
      if (berth.kind === kind && isNearer) {
        best = index;
      }
    }
    return best;
  }

  public static get mill() {
    return MILL;
  }

  public placeOf(index: number): Point {
    return this.berths[index]?.at ?? [0, 0];
  }

  /** Whether a berth has arrived where the owl wants it. */
  public isThere(index: number) {
    return (this.berths[index]?.called ?? 0) > 0.96;
  }

  /** The passenger gets the letter and cheers. */
  public deliver(index: number, time: number) {
    const berth = this.berths[index];
    if (berth !== undefined) {
      berth.caughtAt = time;
      berth.speed = [berth.speed[0], berth.speed[1] + 60];
    }
  }

  /** The weight of an owl that comes or goes. */
  public press(index: number) {
    const berth = this.berths[index];
    if (berth !== undefined) {
      berth.speed = [berth.speed[0], berth.speed[1] + 70];
    }
  }

  /** Everybody aboard waves back at a hoot. */
  public greet(time: number) {
    for (const [index, berth] of this.berths.entries()) {
      if (FLEET[index]?.kind === "balloon") {
        berth.clock = 780;
        berth.busyUntil = time;
        berth.speed = [berth.speed[0], berth.speed[1] - 70];
      }
    }
  }

  public freeze(time: number) {
    this.frozenAt = time;
  }

  public get isFrozen() {
    return this.frost > 0;
  }

  public update(moment: Moment, wish: Wish | null, dragon: Point | null) {
    const { layout, passed, time, past, still } = moment;
    const isSolid = time - this.frozenAt < HOLD;
    this.frost = still
      ? Number(wish?.still === "frost")
      : Math.min(1, Math.max(0, this.frost + past / (isSolid ? 620 : -1000)));
    for (const [index, berth] of this.berths.entries()) {
      const isWished = wish?.berth === index;
      const [homeX, homeY] = mooring(layout, index, passed);
      if (isWished) {
        berth.meet = wish.meet;
      }
      berth.isGlad = isWished && wish.still === "letter";
      const isInTheWay =
        !isWished &&
        Harbour.crowds(homeX, layout, wish !== null, dragon !== null);
      berth.called = ease(berth.called, isWished, 1150, moment);
      if (berth.gone === 0) {
        berth.exit = homeX > layout.width * 0.42 ? layout.width + 84 : -84;
      }
      berth.gone = ease(berth.gone, isInTheWay, 1100, moment);
      const rowY = Harbour.bow(berth, [homeX, homeY], moment, dragon);
      const bob = still ? 0 : Math.sin(time / 1300 + index * 1.9) * 4;
      // One from another land sets out just outside the picture.
      const far = layout.width + 84;
      const fromX = homeX < -84 || homeX > far ? far : homeX;
      const share = smooth(berth.called);
      const x = berth.called > 0 ? mix(fromX, berth.meet[0], share) : homeX;
      const y = mix(rowY, berth.meet[1], share);
      Harbour.spring(berth, moment, FLEET[index]?.kind === "balloon");
      berth.at = [
        x + berth.push[0] + smooth(berth.gone) * (berth.exit - x),
        y + bob + berth.push[1],
      ];
      if (!still) {
        berth.clock += past * (time < berth.busyUntil ? 4 : 1);
      }
    }
  }

  /** Whether a mooring lies where a clip or the dragon needs clear sky. */
  private static crowds(
    x: number,
    { width, height }: Layout,
    isAsked: boolean,
    hasDragon: boolean
  ) {
    // A low sky holds one big act at a time: they are back when it is gone.
    if (hasDragon && height < LOW) {
      return x > -84 && x < width + 84;
    }
    return isAsked && x > width * 0.42 && x < width + 80;
  }

  /** Nobody hides the face of the dragon: it passes over their heads. */
  private static bow(
    berth: Berth,
    [x, y]: Point,
    moment: Moment,
    dragon: Point | null
  ) {
    const isBelow =
      dragon !== null &&
      moment.layout.height >= LOW &&
      x > moment.layout.width * 0.6 &&
      Math.abs(x - dragon[0]) < SHADOW;
    if (isBelow) {
      berth.low = Math.max(y, dragon[1] + 82);
    }
    berth.bowed = ease(berth.bowed, isBelow, 1900, moment);
    return mix(y, berth.low, smooth(berth.bowed));
  }

  /** A balloon gives way to the pointer and swings back. */
  private static spring(berth: Berth, moment: Moment, isLight: boolean) {
    const { pointer, still } = moment;
    if (still) {
      berth.push = [0, 0];
      return;
    }
    const step = Math.min(moment.past, 40) / 1000;
    let [pullX, pullY] = [-berth.push[0] * 26, -berth.push[1] * 26];
    if (pointer && isLight) {
      const dx = berth.at[0] - pointer[0];
      const dy = berth.at[1] - pointer[1];
      const near = Math.max(0, 1 - Math.hypot(dx, dy) / 62);
      pullX += Math.sign(dx || 1) * near * 420;
      pullY -= near * 260;
    }
    const drag = Math.exp(-step * 2.4);
    const [speedX, speedY] = berth.speed;
    berth.speed = [
      (speedX + pullX * step) * drag,
      (speedY + pullY * step) * drag,
    ];
    berth.push = [
      berth.push[0] + berth.speed[0] * step,
      berth.push[1] + berth.speed[1] * step,
    ];
  }

  public poke(at: Point, { time, effects }: Moment) {
    for (const [index, berth] of this.berths.entries()) {
      const { kind, art } = FLEET[index] ?? FLEET[0];
      if (!isOn(ISLES[0], berth.at, at, kind === "isle" ? 0.4 : 0.26)) {
        continue;
      }
      const [x, y] = berth.at;
      berth.busyUntil = time + 2200;
      if (kind === "balloon") {
        // The passenger waves, and the burner lifts them.
        berth.clock = 780;
        berth.speed = [berth.speed[0], -150];
        effects.burst(x, y + 10, time, {
          count: 26,
          colours: CONFETTI,
          speed: 90,
          lift: 60,
          pull: 90,
          life: 1300,
        });
      } else {
        berth.speed = [berth.speed[0], 46];
        const gift = GIFTS[art] ?? GIFTS[0];
        effects.ring(x, y, time, "#fff6c8", 58);
        effects.burst(x, y - 10, time, {
          count: 34,
          speed: 70,
          life: 1700,
          size: 3,
          spread: [40, 26],
          colours: gift?.colours ?? CONFETTI,
          pull: gift?.pull ?? 60,
          lift: gift?.lift ?? 20,
        });
      }
      return true;
    }
    return false;
  }

  public draw(context: Context, sheet: Picture, moment: Moment) {
    const { layout, time, still } = moment;
    for (const [index, berth] of this.berths.entries()) {
      const [x, y] = berth.at;
      if (x < -76 || x > layout.width + 76 || y < -66) {
        continue;
      }
      const { kind, art } = FLEET[index] ?? FLEET[0];
      if (kind === "isle") {
        const isIce = index === MILL && this.frost > 0;
        const strip = isIce ? FROZEN : (ISLES[art] ?? ISLES[0]);
        const step = isIce
          ? Math.min(3, Math.floor(this.frost * 4))
          : tick(strip, still ? 0 : berth.clock);
        stamp(context, sheet, strip, step, berth.at);
        continue;
      }
      const { idle, caught } = BALLOONS[art] ?? BALLOONS[0];
      const since = time - berth.caughtAt;
      const isGlad = still
        ? berth.isGlad
        : since < caught.frames.length * caught.pace;
      const gladly = still ? 3 : tick(caught, since);
      stamp(
        context,
        sheet,
        isGlad ? caught : idle,
        isGlad ? gladly : tick(idle, still ? 900 : berth.clock),
        berth.at
      );
    }
  }
}
