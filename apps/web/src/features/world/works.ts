import { pick } from "./choices";
import { Crew } from "./crew";
import type { Frame } from "./crew-places";
import { disc } from "./draw";
import type { View } from "./draw";
import type { Effects } from "./effects";
import { loadImage } from "./images";
import type { Picture } from "./images";
import type { Point } from "./route";
import { CARD, LEFTOVER, paintCards } from "./works-cards";
import {
  bayOf,
  beltAt,
  bornBy,
  BOW,
  BOW_TIME,
  bowAt,
  CENTRES,
  COUNT,
  CUT,
  doorAge,
  doorFrame,
  DWELL,
  FINALE,
  FLASH,
  IMPACT,
  isChased,
  isLit,
  LEAD,
  leverFrame,
  nextOf,
  RAISE,
  RELEASE,
  REST,
  restingWish,
  RETURN,
  sentAt,
  smooth,
  WAVE,
  WAVE_TIME,
  wishAt,
  wishesAt,
  WRITTEN,
} from "./works-clock";
import type { Wish } from "./works-clock";
import {
  bench,
  loadRecipe,
  publishTag,
  publishWorks,
  recipe,
  RECIPES,
  touchWorks,
  watch,
} from "./works-state";

type Context = CanvasRenderingContext2D;
/** x, y, width and height in `works.webp`. */
type Part = readonly [u: number, v: number, w: number, h: number];

const SHELL: Part = [0, 336, 312, 156];
const DARK: Part = [312, 336, 312, 156];
const FLASHES: Part = [0, 492, 96, 96];
const LEVER: Part = [0, 588, 56, 64];
const PRESS: Part = [0, 652, 52, 48];
const DOOR: Part = [0, 700, 48, 48];
const PUFF: Part = [0, 748, 48, 48];
const QUILL: Part = [0, 796, 42, 44];
const PEN: Part = [0, 840, 42, 44];
const SCISSORS: Part = [0, 884, 44, 44];
const BELT: Part = [352, 884, 266, 8];
const GEARS: Part = [66, 928, 32, 26];
/** Ground of the stop: the bend round the machine, and grass over old shade. */
const GROUND: [part: Part, x: number, y: number][] = [
  [[240, 0, 172, 256], 322, 5152],
  [[0, 928, 66, 30], 0, 5316],
  [[322, 928, 44, 15], 60, 5316],
];

/** Where the machine stands, and its foot line. */
const PLACE = { x: 113, y: 5208 };
const SIZE = { w: 312, h: 156 };
const FOOT = PLACE.y + 154;
const STAND: Point = [PLACE.x - 34, PLACE.y + 93];
/** Where the owl holds on, for every frame of the lever. */
const PERCH: Point[] = [
  [18, 9],
  [28, 15],
  [32, 22],
  [37, 25],
  [41, 32],
  [42, 39],
];
/** Golden knob over the round door: the seat of the foreman. */
const ROOF: Point = [PLACE.x + 259, PLACE.y + 47];
/** Next to the wizard, for the bow. */
const BESIDE: Point = [380, 5411];
const PIPES: Point[] = [
  [72, 34],
  [237, 34],
];
/** Dome, crystal, star and cogs: each throws a light in the finale. */
const STARS: Point[] = [
  [53, 62],
  [124, 50],
  [197, 66],
  [259, 66],
];
/** More outlets that steam while everyone shows off. */
const CHIMNEYS: Point[] = [
  [89, 50],
  [130, 26],
  [229, 48],
];
/** Openings of the four stations: left, top, right. */
const BAYS = [
  [23, 82, 69],
  [94, 82, 141],
  [166, 82, 212],
  [238, 82, 280],
] as const;
const SILL = 127;
/** Moment of a page without motion: something is in every station. */
const STILL = 4710;
/** Columns of the machine that light up with each station. */
const WINGS = [0, 83, 166, 228, 312];
const LAMPS: Point[] = [
  [90, 36],
  [154, 48],
  [218, 36],
];
const TOOL = DWELL / 8;
/** One station on its own, again and again. */
const DEMO = { before: 520, length: 2700 };
/** A visitor who moves keeps the next recipe waiting this long. */
const PATIENCE = 3200;
/** One who worked the machine keeps it until they rest this long. */
const HOLD = 9000;
/** The name of a piece stays this long after a click. */
const TAG_TIME = 1900;
/** The title bar over the map, in CSS pixels. */
const BAR = 56;
/** The last recipe looks on when the first one starts. */
const FIRST_GUESTS = RECIPES.length - 1;
/** The other sheets load when the road gets this near. */
const NEAR = 2600;
/** The owl may take this long to reach the lever. */
const FLIGHT = 2600;

/** Pieces of the map that made way for the machine. */
const CLEARED = new Set([
  "fir/5223",
  "bush/5305",
  "wildflowers/5262",
  "fountain/5257",
  "street-lamp/5291",
  "street-lamp/5387",
]);
/** The tower beside it only fits where the screen has room for both. */
const TOWER = "academy-tower/5243";
const ROOMY = 520;
/** A view this narrow has its panel below the scene, not beside it. */
const PHONE = 230;
/** Art pixels the panel takes beside the scene. */
const PANEL = 126;
const LOST_LIGHTS = new Set([5309, 5365, 5405]);

/** Lanterns that went with their posts. */
export const keepsLight = ([, y]: Point) => !LOST_LIGHTS.has(y);

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Frame of a tool in the course of one rest. */
const frameOf = (age: number) =>
  age < 0 || age >= DWELL ? 0 : Math.floor(age / TOOL);

type Named = NonNullable<ReturnType<Crew["at"]>>;

interface Now {
  view: View;
  time: number;
  still: boolean;
  isApproved: boolean;
  /** The stop is on screen, and no shelf covers it. */
  isHere: boolean;
  /** Where the owl is. */
  owl: Point | null;
  /** Where the wizard stands. */
  wizard: Point;
  pointer: Point | null;
}

/** What the wizard and his owl have to do for the machine. */
export interface Seat {
  at: Point;
  base: number;
  /** The owl holds on, whatever its seat does. */
  isFixed: boolean;
}

function blit(
  context: Context,
  art: Picture,
  [u, v, w, h]: Part,
  frame: number,
  x: number,
  y: number
) {
  context.drawImage(art, u + frame * w, v, w, h, x, y, w, h);
}

/**
 * The recipe as a machine: its four saved steps are four stations on one belt.
 * The approved owl pulls the lever, and seven living pieces come out.
 */
export class Works {
  private art: Picture | null = null;
  /** The living pieces of each recipe, and every stage of making them. */
  private readonly sheets = new Map<number, Picture>();
  private readonly cards = new Map<number, Picture>();
  private readonly asked = new Set<number>();
  private readonly crew = new Crew();
  /** The recipe on the machine. */
  private family = 0;
  private chosen = -Infinity;
  private touched = -Infinity;
  private isHeld = false;
  private restedAt = -Infinity;
  private wavedAt = -Infinity;
  private askedAt = -Infinity;
  private wizard: Point = [350, 5410];
  private named: { one: Named; at: number } | null = null;
  /** Clock of the batch; it stands while one station is looked at. */
  private clock: number | null = null;
  private waited = 0;
  private last = 0;
  private born = 0;
  private pan: number | null = null;
  private watched: { station: number; at: number } | null = null;
  private pointer: Point | null = null;
  private movedAt = -Infinity;
  private jolt = -Infinity;
  private weight = 0;
  private isStill = false;
  private isPhone = false;
  /** 1 while the tools hang high, clear of what arrives on the belt. */
  private hoist = 0;
  /** Set in the frame the wizard has to lift his staff. */
  public isRaising = false;

  public load() {
    const load = async () => {
      this.art = await loadImage("works");
      await this.fetch(0);
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The square stays empty.
    load().catch(() => null);
  }

  /** Loads the pieces of a recipe and paints their cards, once. */
  private async fetch(family: number) {
    const { id } = RECIPES[family] ?? {};
    if (!this.art || !id || this.asked.has(family)) {
      return;
    }
    this.asked.add(family);
    const sheet = await loadImage(`crew/${id}`);
    const cards = paintCards(this.art, family);
    this.sheets.set(family, sheet);
    if (cards) {
      this.cards.set(family, cards);
    }
    // A page without motion is painted again only when something changes.
    recipe.setState((state) => ({ ...state }));
  }

  private want(family: number) {
    if (this.art && !this.asked.has(family)) {
      // oxlint-disable-next-line promise/prefer-await-to-then -- The machine waits.
      this.fetch(family).catch(() => null);
    }
  }

  /** One sheet at a time: first who looks on, then the recipes in turn. */
  private stock(view: View) {
    const isNear = Math.abs(view.y - PLACE.y) < NEAR;
    if (!isNear || this.sheets.size < this.asked.size) {
      return;
    }
    if (!this.sheets.has(FIRST_GUESTS)) {
      this.want(FIRST_GUESTS);
    } else if (this.clock !== null) {
      this.want(nextOf(this.family, RECIPES.length));
    }
  }

  public static isOutside(view: View) {
    return PLACE.y - 60 > view.y + view.height || FOOT + 110 < view.y;
  }

  /** Whether a piece of the baked map makes way for the machine. */
  public static clears(kind: string, y: number, width: number) {
    const key = `${kind}/${y}`;
    return CLEARED.has(key) || (key === TOWER && width < ROOMY);
  }

  /** What of the square can be seen once the camera rests. */
  private square({ width, height }: View): Frame {
    const free = this.isPhone ? width : width - PANEL;
    const left = PLACE.x - 43;
    const most = Math.max(left, PLACE.x + SIZE.w + 10 - free);
    const start = this.isPhone ? most : (left + most) / 2;
    const top = PLACE.y - this.riseOf(height);
    const bar = Math.ceil((BAR * width) / innerWidth);
    return {
      left: start,
      right: start + free,
      top: top + bar,
      bottom: top + height,
    };
  }

  private riseOf(height: number) {
    return this.isPhone
      ? 69
      : Math.max(8, Math.round(26 + (height - 301) * 0.48));
  }

  /** How many of the seven are on the square. */
  public get arrived() {
    return this.crew.home.filter(Boolean).length;
  }

  /** Lamps of the machine that shine on the night around it. */
  public get lights(): Point[] {
    return LAMPS.filter((_, index) => this.isBright(index)).map(([x, y]) => [
      PLACE.x + x,
      PLACE.y + y,
    ]);
  }

  /** Top-left corner that shows the machine beside the panel. */
  public frame(base: Point, near: number, width: number, height: number) {
    this.weight = smooth(clamp(near));
    if (this.weight === 0) {
      this.pan = null;
      return base;
    }
    this.isPhone = width < PHONE;
    this.pan ??= this.aim(width);
    const rise = this.riseOf(height);
    return [
      base[0] + (this.pan - base[0]) * this.weight,
      base[1] + (PLACE.y - rise - base[1]) * this.weight,
    ] satisfies Point;
  }

  /** Left edge that fits; where not all of it does, the view goes along. */
  private aim(width: number) {
    const free = this.isPhone ? width : width - PANEL;
    const left = PLACE.x - 43;
    const right = Math.max(left, PLACE.x + SIZE.w + 10 - free);
    return left + (right - left) * this.reach();
  }

  private reach() {
    if (this.isStill) {
      return this.isPhone ? 1 : 0.5;
    }
    if (this.watched) {
      return this.watched.station / 3;
    }
    const { clock } = this;
    if (clock === null || clock < RELEASE) {
      return 0;
    }
    const way = smooth(clamp((clock - RELEASE) / 3600));
    return !this.isPhone && clock > FINALE ? 0.5 : way;
  }

  /** Where the owl belongs while the machine is on screen. */
  public get seat(): Seat | null {
    if (this.weight < 0.55 || !this.art) {
      return null;
    }
    const { clock } = this;
    const isWaiting = clock === null || clock < RELEASE;
    if (isWaiting) {
      const [x, y] = PERCH[leverFrame(clock)] ?? [0, 0];
      return {
        at: [STAND[0] + x, STAND[1] + y],
        base: FOOT + 2,
        isFixed: clock !== null && clock > 0,
      };
    }
    return clock < FINALE || this.isStill || this.isPhone
      ? { at: ROOF, base: FOOT + 2, isFixed: false }
      : { at: BESIDE, base: BESIDE[1] + 1, isFixed: false };
  }

  public get bow() {
    return this.clock === null || this.isStill ? 0 : bowAt(this.clock);
  }

  /** Runs the clock on, and everything that hangs on it. */
  public follow(now: Now, effects: Effects) {
    const { time, still, isApproved, view, pointer } = now;
    const past = Math.min(100, Math.max(0, time - this.last));
    this.last = time;
    this.isStill = still;
    this.isRaising = false;
    if (
      pointer?.[0] !== this.pointer?.[0] ||
      pointer?.[1] !== this.pointer?.[1]
    ) {
      this.movedAt = time;
    }
    this.pointer = pointer;
    this.look(time);
    this.isPhone = view.width < PHONE;
    this.wizard = now.wizard;
    this.stock(view);
    this.crew.arrange({
      frame: this.square(view),
      isPhone: this.isPhone,
      view,
      time,
    });
    if (still) {
      this.family = recipe.state.family;
      this.want(this.family);
      this.clock = isApproved ? STILL : null;
      const before = (this.family + FIRST_GUESTS) % RECIPES.length;
      this.crew.settle(
        this.family,
        isApproved,
        this.sheets.has(before) ? before : null
      );
    } else {
      this.choose(isApproved, time, now.isHere);
      this.approve(isApproved, time);
      if (now.isHere) {
        this.run(now, past, effects);
        const isPosing =
          this.clock !== null && this.clock > FLASH && this.clock < WAVE;
        this.crew.step(past, isPosing, effects);
      }
    }
    this.lift(past);
    this.report();
    this.label(view, time);
    this.panOn(past, view.width);
  }

  /** The visitor picks a recipe, or works the machine by hand. */
  private choose(isApproved: boolean, time: number, isHere: boolean) {
    const { family, chosen, touched, answered } = recipe.state;
    if (touched !== this.touched) {
      this.touched = touched;
      this.isHeld = touched > 0;
    }
    if (!isHere) {
      // Whoever leaves hands the machine back.
      this.isHeld = false;
    }
    if (
      !this.crew.hasGuests &&
      this.sheets.has(FIRST_GUESTS) &&
      this.family === 0 &&
      (this.clock ?? 0) < FINALE - 5000
    ) {
      this.crew.welcome(FIRST_GUESTS, isHere);
    }
    if (family !== this.family) {
      this.turnTo(family, isApproved, time);
    } else if (chosen !== this.chosen && chosen > 0) {
      // The recipe that is on already answers with a show.
      this.crew.wave(600);
      this.jolt = time;
    }
    this.chosen = chosen;
    if (this.clock !== null && this.clock < 0 && answered > this.askedAt) {
      this.clock = 0;
      this.waited = 0;
    }
  }

  /** Puts another recipe on: the seven make room, the new sample shows. */
  private turnTo(family: number, isApproved: boolean, time: number) {
    this.family = family;
    this.want(family);
    this.crew.promote();
    this.born = 0;
    this.askedAt = time;
    this.clock = isApproved ? RETURN : null;
  }

  /** Name of the piece that was clicked, for the panel to show. */
  private label(view: View, time: number) {
    const { named } = this;
    const found =
      named && time - named.at < TAG_TIME ? this.crew.nameOf(named.one) : null;
    if (!found) {
      this.named = null;
      publishTag(null);
      return;
    }
    const size = Math.round(innerWidth / (view.width - 1));
    const [x, y] = found.at;
    publishTag({
      name: found.name,
      x: Math.round((x - view.x) * size),
      y: Math.round((y - view.y) * size),
    });
  }

  /** The tools go up as long as there is something to work on. */
  private lift(past: number) {
    const isBusy =
      this.watched !== null ||
      (this.clock !== null && this.clock > 0 && this.clock < FINALE - 2200);
    const share = this.isStill ? 1 : 1 - Math.exp(-past / 130);
    this.hoist += ((isBusy ? 1 : 0) - this.hoist) * share;
  }

  private panOn(past: number, width: number) {
    if (this.pan === null) {
      return;
    }
    const share = this.isStill ? 1 : 1 - Math.exp(-past / 420);
    this.pan += (this.aim(width) - this.pan) * share;
  }

  /** Takes up the station the visitor looks at, and lets go of it in time. */
  private look(time: number) {
    const { station, until } = bench.state;
    if (station === null || time > until) {
      if (station !== null) {
        watch(null);
      }
      this.watched = null;
    } else if (this.watched?.station !== station) {
      this.watched = { station, at: time };
    }
  }

  private approve(isApproved: boolean, time: number) {
    if (isApproved && this.clock === null) {
      this.clock = 0;
      this.waited = 0;
      this.born = 0;
    } else if (!isApproved && this.clock !== null) {
      this.clock = null;
      this.askedAt = time;
      this.born = 0;
      this.crew.promote();
    }
  }

  private run({ time, owl, view }: Now, past: number, effects: Effects) {
    if (this.clock === null || this.watched) {
      return;
    }
    const { clock } = this;
    if (clock <= 0 && !this.sheets.has(this.family)) {
      return;
    }
    if (clock === 0) {
      // Nothing moves before the owl sits on the lever.
      const { at } = this.seat ?? { at: null };
      const gap = at && owl ? Math.hypot(at[0] - owl[0], at[1] - owl[1]) : 0;
      this.waited += past;
      if (gap > 7 && this.waited < FLIGHT) {
        return;
      }
    }
    if (clock >= REST - 200 && this.isKept(time)) {
      return;
    }
    let next = clock + past;
    if (clock < 0 && next >= 0) {
      next = 0;
      this.waited = 0;
    }
    if (clock < FINALE && next >= FINALE && !this.crew.isGathered) {
      next = clock;
    }
    this.clock = next;
    if (next >= REST) {
      this.isHeld = false;
      this.again();
      return;
    }
    this.celebrate(clock, next, time, view, effects);
    Works.sparkle(clock, next, time, effects);
    const born = bornBy(next);
    while (this.born < born) {
      this.crew.release(this.family, this.born);
      this.born += 1;
      effects.burst(PLACE.x + 284, PLACE.y + 106, time, {
        count: 16,
        colours: ["#fff6d8", "#ffce6a", "#ffffff"],
        speed: 50,
        lift: 34,
        pull: 90,
        life: 700,
      });
    }
  }

  /** The visitor is busy here, so the recipe stays. */
  private isKept(time: number) {
    return (
      time - this.movedAt < PATIENCE ||
      (this.isHeld && time - Math.max(this.touched, this.restedAt) < HOLD) ||
      !this.sheets.has(nextOf(this.family, RECIPES.length))
    );
  }

  /** The seven make room, and the next recipe shows its sample. */
  private again() {
    loadRecipe(nextOf(this.family, RECIPES.length));
  }

  /** The visitor pulls the lever. */
  private pull(time: number) {
    this.jolt = time;
    touchWorks();
    if (this.clock === null) {
      pick({ approved: true });
    } else if (this.clock < 0) {
      this.clock = 0;
    } else if (this.clock > WAVE) {
      this.again();
    }
  }

  /** The picture of all seven, the wave of tricks and the bow. */
  private celebrate(
    from: number,
    to: number,
    time: number,
    view: View,
    effects: Effects
  ) {
    const passed = (moment: number) => from < moment && to >= moment;
    this.isRaising = passed(RAISE);
    if (passed(FLASH)) {
      this.crew.pose();
    }
    if (passed(BOW + BOW_TIME)) {
      this.restedAt = time;
    }
    if (passed(WAVE)) {
      this.crew.wave(WAVE_TIME);
      this.wavedAt = time;
      for (const [x, y] of PIPES) {
        effects.burst(PLACE.x + x, PLACE.y + y - 8, time, {
          count: 40,
          colours: ["#ffe08a", "#8fe4ff", "#ff9ad0", "#ffffff"],
          speed: 74,
          lift: 96,
          pull: 120,
          life: 1700,
          size: view.width < 230 ? 2 : 3,
          spread: [12, 4],
        });
      }
    }
  }

  /** Light and scraps in the moment a tool does its work. */
  private static sparkle(
    from: number,
    to: number,
    time: number,
    effects: Effects
  ) {
    for (let index = 0; index < COUNT; index += 1) {
      const before = wishAt(index, from);
      const wish = wishAt(index, to);
      if (!before || !wish || before.station !== wish.station) {
        continue;
      }
      const passed = (age: number) => before.age < age && wish.age >= age;
      Works.answer(wish.station, passed, time, effects);
    }
  }

  private static answer(
    station: number,
    passed: (age: number) => boolean,
    time: number,
    effects: Effects
  ) {
    const x = PLACE.x + (CENTRES[station] ?? 0);
    const y = PLACE.y + 104;
    if (station === 0 && passed(WRITTEN)) {
      effects.burst(x, y, time, {
        count: 10,
        colours: ["#ff9ad0", "#ffffff", "#ffe08a"],
        speed: 30,
        lift: 16,
        pull: 30,
        life: 520,
        spread: [18, 16],
      });
    } else if (station === 1 && passed(IMPACT)) {
      effects.burst(x, y + 16, time, {
        count: 16,
        colours: ["#ffffff", "#8ff0ff", "#35c9e8"],
        speed: 70,
        lift: 12,
        pull: 120,
        life: 480,
        spread: [16, 4],
      });
    } else if (station === 2 && passed(CUT)) {
      effects.burst(x, y, time, {
        count: 12,
        colours: ["#ff3d9a", "#ff8ac4", "#ffd35a"],
        speed: 44,
        lift: 26,
        pull: 170,
        life: 620,
        spread: [16, 12],
      });
    }
  }

  private report() {
    const busy = CENTRES.map(() => false);
    if (this.watched) {
      busy[this.watched.station] = true;
    } else if (this.clock !== null) {
      for (const wish of wishesAt(this.clock)) {
        busy[bayOf(wish)] = true;
      }
      // The door stays busy until the piece is through.
      const door = doorAge(this.clock);
      busy[3] ||= door > 0 && door < 640;
    }
    publishWorks(busy, this.crew.home, this.isAsking);
  }

  /** The sample waits for its approval. */
  private get isAsking() {
    return this.clock === null || this.clock < 0;
  }

  /** Answers a click: a piece, the sample, the lever, or a station. */
  public poke(x: number, y: number, time: number) {
    const one = this.crew.at(x, y);
    if (one !== null) {
      this.crew.perform(one);
      this.named = { one, at: time };
      touchWorks();
      return true;
    }
    const [cardX, cardY] = this.sampleAt(0);
    if (this.isAsking && Math.hypot(x - cardX, y - cardY) < 30) {
      this.pull(time);
      return true;
    }
    const isLever =
      x > STAND[0] - 14 &&
      x < STAND[0] + 38 &&
      y > STAND[1] - 44 &&
      y < STAND[1] + 64;
    if (isLever) {
      this.pull(time);
      return true;
    }
    const isInside =
      x > PLACE.x && x < PLACE.x + SIZE.w && y > PLACE.y + 24 && y < FOOT;
    if (!isInside) {
      return false;
    }
    const station = WINGS.findLastIndex((edge) => x >= PLACE.x + edge);
    touchWorks();
    watch(this.watched?.station === station ? null : station, 5600);
    return true;
  }

  private isBright(station: number) {
    if (this.watched) {
      return this.watched.station === station;
    }
    if (this.clock === null || this.isStill) {
      return this.clock !== null;
    }
    return isLit(station, this.clock) && !isChased(station, this.clock);
  }

  public drawShade(context: Context, view: View) {
    if (!this.art || Works.isOutside(view)) {
      return;
    }
    for (const [part, x, y] of GROUND) {
      blit(context, this.art, part, 0, x - view.x, y - view.y);
    }
    const left = PLACE.x - view.x;
    const foot = FOOT - view.y;
    context.fillStyle = "rgba(12, 10, 34, 0.42)";
    context.fillRect(left + 6, foot - 8, SIZE.w - 18, 10);
    context.fillRect(left + 14, foot + 2, SIZE.w - 8, 3);
    context.fillRect(left + 26, foot + 5, SIZE.w - 26, 2);
    context.fillRect(STAND[0] - view.x + 1, STAND[1] - view.y + 56, 38, 8);
  }

  public actors(view: View, time: number) {
    const { art } = this;
    if (!art || Works.isOutside(view)) {
      return [];
    }
    const clock = this.isStill ? 0 : time;
    const pointed = this.pointer && this.crew.at(...this.pointer);
    return [
      {
        base: FOOT,
        draw: (context: Context) => {
          this.drawMachine(context, art, view, clock);
        },
      },
      {
        base: FOOT + 1,
        draw: (context: Context) => {
          const [x, y] = STAND;
          const isNudged = time - this.jolt < 240;
          const frame = Math.max(leverFrame(this.clock), isNudged ? 1 : 0);
          blit(context, art, LEVER, frame, x - view.x, y - view.y);
        },
      },
      ...this.crew.actors(this.sheets, view, clock, pointed),
      {
        base: Infinity,
        draw: (context: Context) => {
          this.drawSample(context, view, time);
          this.drawAnswer(context, art, view, time);
          this.drawFlash(context, art, view);
        },
      },
    ];
  }

  /** Middle of the sample's card, over the wizard or on its way. */
  private sampleAt(time: number): Point {
    const [x, y] = this.wizard;
    const from: Point = [x + 2, y - 108];
    const t = sentAt(this.clock);
    const to: Point = [PLACE.x + CENTRES[0], PLACE.y + 105];
    const float = t > 0 || time === 0 ? 0 : Math.round(Math.sin(time / 420));
    return [
      from[0] + (to[0] - from[0]) * smooth(t),
      from[1] +
        (to[1] - from[1]) * smooth(t) -
        4 * t * (1 - t) * 46 +
        float * 2,
    ];
  }

  /** The one piece to approve; then the machine takes it as its pattern. */
  private drawSample(context: Context, view: View, time: number) {
    const cards = this.cards.get(this.family);
    const { sample } = RECIPES[this.family] ?? {};
    const isGone = this.isStill ? this.clock !== null : sentAt(this.clock) >= 1;
    const age = this.isStill ? Infinity : time - this.askedAt;
    if (!cards || sample === undefined || isGone || this.weight < 0.9) {
      return;
    }
    const [x, y] = this.sampleAt(this.isStill ? 0 : time);
    // It unrolls from its middle.
    const h = Math.min(CARD, Math.floor(age / 40) * 8);
    const cut = (CARD - h) / 2;
    const left = Math.round(x - view.x) - CARD / 2;
    const top = Math.round(y - view.y) - CARD / 2 + cut;
    context.fillStyle = "rgba(12, 10, 34, 0.45)";
    context.fillRect(left + 6, top + 4, CARD - 8, h);
    if (h > 0) {
      const v = sample * CARD + cut;
      context.drawImage(cards, 2 * CARD, v, CARD, h, left, top, CARD, h);
    }
  }

  /** The machine joins the finale: its lights burst from left to right. */
  private drawAnswer(context: Context, art: Picture, view: View, time: number) {
    if (this.isStill) {
      return;
    }
    for (const [index, [x, y]] of STARS.entries()) {
      const age = time - this.wavedAt - 120 - index * 330;
      const frame = Math.floor(age / 75);
      if (frame >= 0 && frame < 6) {
        const left = PLACE.x + x - 48 - view.x;
        const top = PLACE.y + y - 48 - view.y;
        blit(context, art, FLASHES, frame, left, top);
      }
    }
  }

  /** The flash of the group picture, from the stone in the staff. */
  private drawFlash(context: Context, art: Picture, view: View) {
    const age = (this.clock ?? 0) - FLASH;
    const frame = Math.floor(age / 85);
    if (this.isStill || frame < 0 || frame > 5) {
      return;
    }
    if (frame === 2 || frame === 3) {
      context.fillStyle = `rgba(255, 250, 226, ${frame === 2 ? 0.3 : 0.16})`;
      context.fillRect(0, 0, view.width, view.height);
    }
    blit(context, art, FLASHES, frame, 322 - 48 - view.x, 5338 - 48 - view.y);
  }

  private drawMachine(
    context: Context,
    art: Picture,
    view: View,
    time: number
  ) {
    const left = PLACE.x - view.x;
    const top = PLACE.y - view.y;
    const wishes = this.wishes(time);
    for (const [station, [x, y, end]] of BAYS.entries()) {
      const isLitUp = this.isBright(station);
      context.fillStyle = isLitUp ? "#15184a" : "#0a0a31";
      context.fillRect(left + x, top + y, end - x, SILL - y);
      if (isLitUp && station < 3) {
        const middle = left + (CENTRES[station] ?? 0);
        context.fillStyle = "#1d2260";
        context.fillRect(middle - 16, top + y, 32, SILL - y);
        context.fillStyle = "#2a2f7a";
        context.fillRect(middle - 9, top + y, 18, SILL - y);
      }
    }
    context.save();
    context.beginPath();
    context.rect(left + 8, top + 80, 282, SILL - 80);
    context.clip();
    const cards = this.cards.get(this.family);
    if (cards) {
      for (const wish of wishes) {
        Works.drawWish(context, cards, wish, left, top);
      }
    }
    this.drawTools(context, art, wishes, left, top, time);
    context.restore();
    blit(context, art, SHELL, 0, left, top);
    for (const [station, start] of WINGS.entries()) {
      const end = WINGS[station + 1];
      if (end !== undefined && !this.isBright(station)) {
        const [u, v, , h] = DARK;
        const w = end - start;
        context.drawImage(art, u + start, v, w, h, left + start, top, w, h);
      }
    }
    this.drawRound(context, art, wishes, left, top, time);
    this.drawSteam(context, art, left, top, time);
  }

  /** What rides on the belt: the batch, or the one that is looked at. */
  private wishes(time: number) {
    const { watched, clock } = this;
    if (watched) {
      const age = this.isStill ? DEMO.before : time - watched.at;
      const turn = Math.floor(age / DEMO.length);
      const rest = (age % DEMO.length) - DEMO.before;
      const before = watched.station === 0 ? -LEAD : 0;
      const isGone = watched.station === 3 && rest > 240;
      return isGone
        ? []
        : [
            restingWish(
              (turn + watched.station) % COUNT,
              watched.station,
              this.isStill ? 300 : Math.max(before, rest)
            ),
          ];
    }
    return clock === null ? [] : wishesAt(clock);
  }

  private static drawWish(
    context: Context,
    art: Picture,
    wish: Wish,
    left: number,
    top: number
  ) {
    const { index, station, age, face, share } = wish;
    const isPressed = station === 1 && age >= IMPACT && age < IMPACT + 190;
    const x = left + Math.round(wish.x) - CARD / 2;
    const y = top + 81 + (isPressed ? 1 : 0);
    const draw = (column: number, dx: number, from: number, to: number) => {
      const h = to - from;
      if (h > 0) {
        const [u, v] = [column * CARD, index * CARD + from];
        context.drawImage(art, u, v, CARD, h, x + dx, y + from, CARD, h);
      }
    };
    const row = Math.round(share * CARD);
    if (station === 0 && face === 1 && share < 1) {
      // The words turn into a picture behind a line of light.
      draw(0, 0, row, CARD);
      draw(1, 0, 0, row);
      context.fillStyle = "#fff6d8";
      context.fillRect(x + 2, y + row - 1, CARD - 4, 2);
      return;
    }
    draw(face, 0, 0, row);
    const past = age - CUT;
    if (station === 2 && past >= 0 && past < 420) {
      Works.drawScraps(context, art, index, x, y, past);
    }
  }

  /** Both halves of the empty card fall away from the figure. */
  private static drawScraps(
    context: Context,
    art: Picture,
    index: number,
    x: number,
    y: number,
    past: number
  ) {
    const t = past / 420;
    const fall = Math.round(t * t * 52);
    const apart = Math.round(t * 14);
    const half = CARD / 2;
    const u = LEFTOVER * CARD;
    const v = index * CARD;
    context.drawImage(art, u, v, half, CARD, x - apart, y + fall, half, CARD);
    context.drawImage(
      art,
      u + half,
      v,
      half,
      CARD,
      x + half + apart,
      y + fall,
      half,
      CARD
    );
  }

  private drawTools(
    context: Context,
    art: Picture,
    wishes: Wish[],
    left: number,
    top: number,
    time: number
  ) {
    const at = (station: number) => {
      const wish = wishes.find(
        (one) => one.station === station && !one.isMoving
      );
      return wish ? wish.age : -Infinity;
    };
    const pen = at(0);
    if (pen === -Infinity) {
      const isAwake = this.isBright(0);
      const frame = isAwake ? Math.floor(time / 190) % 8 : 0;
      blit(context, art, QUILL, frame, left + 25, top + 82);
    } else if (pen < WRITTEN) {
      const t = clamp((pen + LEAD) / (WRITTEN + LEAD));
      const swing = Math.round(Math.sin(t * Math.PI * 7) * 9);
      const x = left + 30 + swing;
      const y = top + 60 + Math.round(t * 32);
      blit(context, art, PEN, Math.floor(pen / 60 + 8) % 8, x, y);
    } else {
      const lift = Math.round(clamp((pen - WRITTEN) / 260) * 40);
      blit(context, art, PEN, 0, left + 38, top + 92 - lift);
    }
    // Down for the one moment that counts, then out of the way again.
    const rise = (age: number, height: number) => {
      const down = this.isStill
        ? 0
        : clamp((age - 90) / 210) - clamp((age - 500) / 230);
      return Math.round(this.hoist * height * (1 - smooth(down)));
    };
    const [press, cut] = [at(1), at(2)];
    const pressTop = top + 80 - rise(press, 20);
    const cutTop = top + 82 - rise(cut, 32);
    blit(context, art, PRESS, frameOf(press), left + 92, pressTop);
    blit(context, art, SCISSORS, frameOf(cut), left + 168, cutTop);
  }

  /** The round door, the cogs over it and the belt in front. */
  private drawRound(
    context: Context,
    art: Picture,
    wishes: Wish[],
    left: number,
    top: number,
    time: number
  ) {
    const { clock, watched } = this;
    const filing = wishes.find(({ x }) => x > 236);
    let age = clock === null ? -Infinity : doorAge(clock);
    if (watched) {
      const since = ((time - watched.at) % DEMO.length) - DEMO.before;
      age = watched.station === 3 ? since : -Infinity;
    }
    if (this.isStill) {
      age = clock === null ? -Infinity : 300;
    }
    const frame = doorFrame(age);
    if (frame > 2 && frame < 6) {
      context.fillStyle = "rgba(255, 206, 106, 0.16)";
      disc(context, left + 259, top + 104, 34);
    }
    blit(context, art, DOOR, frame, left + 235, top + 80);
    if (filing) {
      context.save();
      context.beginPath();
      context.rect(left + 239, top + 80, 40, 47);
      context.clip();
      const sink = filing.age > 60 ? Math.round((filing.age - 60) / 9) : 0;
      const cards = this.cards.get(this.family);
      if (cards) {
        Works.drawWish(context, cards, filing, left, top);
      }
      if (sink > 0) {
        // It dissolves into the light, row by row.
        const [u, v] = [DOOR[0] + 4 * 48, DOOR[1]];
        const h = Math.min(40, sink * 2);
        context.drawImage(
          art,
          u + 12,
          v + 6,
          30,
          h,
          left + 247,
          top + 86,
          30,
          h
        );
      }
      context.restore();
    }
    const isRunning = clock !== null && clock > 300 && !watched;
    const cog = isRunning ? Math.floor(time / 95) % 8 : 0;
    blit(context, art, GEARS, cog, left + 243, top + 52);
    const [u, v, w, h] = BELT;
    const tread = isRunning ? Math.floor(beltAt(clock) / 2) % 4 : 0;
    context.drawImage(art, u, v + tread * h, w, h, left + 11, top + 126, w, h);
  }

  /** It breathes slowly in its sleep and puffs with every beat at work. */
  private drawSteam(
    context: Context,
    art: Picture,
    left: number,
    top: number,
    time: number
  ) {
    const isAwake =
      this.clock !== null && this.clock > 300 && this.clock < BOW + BOW_TIME;
    const gap = isAwake ? 1150 : 3600;
    const pace = isAwake ? 105 : 210;
    for (const [index, [x, y]] of PIPES.entries()) {
      const age = (time + (index * gap) / 2) % gap;
      const frame = this.isStill ? 3 : Math.floor(age / pace);
      if (frame < 8) {
        const rise = this.isStill ? 8 : Math.round(age / (isAwake ? 42 : 90));
        blit(context, art, PUFF, frame, left + x - 24, top + y - 30 - rise);
      }
    }
    for (const [index, [x, y]] of CHIMNEYS.entries()) {
      const age = time - this.wavedAt - 260 - index * 210;
      const frame = Math.floor((age % 900) / 112);
      if (!this.isStill && age >= 0 && age < 1800) {
        const rise = Math.round((age % 900) / 30);
        blit(context, art, PUFF, frame, left + x - 24, top + y - 30 - rise);
      }
    }
  }
}
