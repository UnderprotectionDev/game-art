import {
  bounce,
  hopCell,
  hops,
  idleCell,
  leaps,
  PEAK,
  poseAt,
  trickCell,
  TRICK_TIME,
} from "./crew-moves";
import type { Leg } from "./crew-moves";
import { ANSWERS, placesFor, SEATING, seatsFor } from "./crew-places";
import type { Frame, Spot } from "./crew-places";
import type { View } from "./draw";
import type { Effects } from "./effects";
import type { Picture } from "./images";
import type { Point } from "./route";
import { COUNT } from "./works-clock";
import { RECIPES } from "./works-state";

type Context = CanvasRenderingContext2D;

const ROW = 80;
/** Way down the slide, on the map, and the stones in front of it. */
const SLIDE: Point[] = [
  [396, 5330],
  [405, 5337],
  [413, 5349],
  [420, 5355],
];
const SLIDE_TIME = 420;
const LANDING: Point = [423, 5380];
/** They pass in front of the wizard. */
const LANE: Point = [382, 5432];
/** Furthest to the left the camera goes at this stop. */
const WEST = 70;
/** One of the seven does its trick unasked this often, an onlooker less. */
const SOLO = 2300;
const CALM = 6700;
/** This long a piece looks at what caught its eye. */
const GLANCE = 1500;
/** These rest on a still phone, where their tricks would hide the others. */
const STAGGER = new Set([1, 3, 4, 5]);
/** The one that floats. */
const isMoth = (one: Critter) => one.family === 0 && one.index === 0;

interface Critter {
  family: number;
  index: number;
  /** One of the seven of now, one that looks on, or one that goes. */
  role: "fresh" | "guest" | "leaving";
  /** Its place; the seven take theirs from the size of the screen. */
  spot: Spot;
  /** Jumps it still has to do; without them it is at its place. */
  legs: Leg[] | null;
  /** Milliseconds on its way or at its place; below zero it waits. */
  age: number;
  /** Milliseconds into its trick; below zero it is about to do it. */
  trick: number;
  hasAnswered: boolean;
  glance: { x: number; left: number } | null;
}

export interface Scene {
  frame: Frame;
  isPhone: boolean;
  view: View;
  time: number;
}

const seedOf = ({ family, index }: Critter) => family * 7 + index + 1;
const isHome = (one: Critter) => one.legs === null;
const isIdle = (one: Critter) => isHome(one) && one.trick > TRICK_TIME;

/** From a seat back to the ground, or nothing where it stands there. */
function descend({ at, up, base }: Spot): Leg[] {
  return up ? leaps([at, ...up.toReversed()], base ?? at[1]) : [];
}

function ascend({ at, up, base }: Spot): Leg[] {
  return up ? leaps([...up, at], base ?? at[1]) : [];
}

const footOf = ({ at, up }: Spot): Point => up?.[0] ?? at;
const wayBack = ({ via }: Spot): Point[] => via?.toReversed() ?? [];

/** From one place to another, over the ground between them. */
function journey(from: Spot, to: Spot): Leg[] {
  return [
    ...descend(from),
    ...hops([footOf(from), ...wayBack(from), ...(to.via ?? []), footOf(to)]),
    ...ascend(to),
  ];
}

/** The pieces once they are alive: the seven of now, and who looks on. */
export class Crew {
  private critters: Critter[] = [];
  private scene: Scene | null = null;
  private solo = 0;
  private calm = 0;
  private turn = 0;

  private get fresh() {
    return this.critters.filter(({ role }) => role === "fresh");
  }

  private get guests() {
    return this.critters.filter(({ role }) => role === "guest");
  }

  /** Which of the seven are on the square. */
  public get home() {
    const home = Array.from({ length: COUNT }, () => false);
    for (const one of this.fresh) {
      home[one.index] = isHome(one) || one.age > SLIDE_TIME;
    }
    return home;
  }

  public get isGathered() {
    const { fresh } = this;
    return fresh.length === COUNT && fresh.every(isHome);
  }

  public get hasGuests() {
    return this.critters.some(({ role }) => role !== "fresh");
  }

  private static create(
    family: number,
    index: number,
    role: Critter["role"],
    spot: Spot
  ): Critter {
    return {
      family,
      index,
      role,
      spot,
      legs: null,
      age: 0,
      trick: Infinity,
      hasAnswered: true,
      glance: null,
    };
  }

  /** Tells the crew how much of the square can be seen. */
  public arrange(scene: Scene) {
    this.scene = scene;
    const places = placesFor(scene.frame, scene.isPhone);
    for (const one of this.critters) {
      const place = places.at(one.index);
      if (one.role === "fresh" && isHome(one) && place) {
        one.spot = place;
      }
    }
  }

  /** Sends one of the seven out over the slide. */
  public release(family: number, index: number) {
    const { scene } = this;
    const places = scene ? placesFor(scene.frame, scene.isPhone) : [];
    const spot = places.at(index);
    if (!spot) {
      return;
    }
    if (index === 0) {
      this.clearPlaces(places);
    }
    const one = Crew.create(family, index, "fresh", spot);
    const end = SLIDE.at(-1) ?? LANDING;
    const slide = SLIDE.slice(1).map((to, part) => ({
      from: SLIDE[part] ?? to,
      to,
      time: SLIDE_TIME / (SLIDE.length - 1),
      lift: 0,
      // On the slide it is in front of the machine.
      base: LANDING[1],
    }));
    one.legs = [
      ...slide,
      { from: end, to: LANDING, time: 360, lift: 14, base: LANDING[1] },
      ...hops([LANDING, LANE, footOf(spot)]),
      ...ascend(spot),
    ];
    this.critters.push(one);
  }

  /** Those who look on from the start; late ones come in from the left. */
  public welcome(family: number, isSeen: boolean) {
    const { view } = this.scene ?? {};
    const seated = this.audience(family);
    const guests = seated.length > 0 ? seated : this.earlyBirds(family);
    if (isSeen && view) {
      for (const [turn, one] of guests.entries()) {
        const gate: Spot = { at: [view.x - 40, footOf(one.spot)[1]] };
        one.legs = journey(gate, one.spot);
        one.age = -turn * 380;
      }
    }
    this.critters.push(...guests);
  }

  /** A short screen has no seats: three keep the places of the seven warm. */
  private earlyBirds(family: number) {
    const { scene } = this;
    const places = scene ? placesFor(scene.frame, scene.isPhone) : [];
    return [0, 2, 4].flatMap((index) => {
      const spot = places.at(index);
      return spot ? [Crew.create(family, index, "guest", spot)] : [];
    });
  }

  /** They go when the first of the seven comes out. */
  private clearPlaces(places: Spot[]) {
    const early = this.guests.filter(({ spot }) => places.includes(spot));
    for (const [turn, one] of early.entries()) {
      this.sendOff(one, turn * 450);
    }
  }

  private audience(family: number) {
    const { scene } = this;
    if (!scene) {
      return [];
    }
    return seatsFor(scene.frame, scene.isPhone).flatMap((spot, seat) => {
      const index = SEATING[family]?.[seat];
      return spot && index !== undefined
        ? [Crew.create(family, index, "guest", spot)]
        : [];
    });
  }

  /**
   * The seven say goodbye. Some take the seats of the onlookers, who leave;
   * the others go one by one, so the square is never empty.
   */
  public promote() {
    const { scene } = this;
    if (!scene) {
      return;
    }
    // Whoever still waited to leave goes now.
    for (const one of this.critters) {
      if (one.role === "leaving") {
        one.age = Math.max(one.age, -200);
      }
    }
    const seats = seatsFor(scene.frame, scene.isPhone);
    const { fresh } = this;
    if (fresh.length > 0) {
      for (const [turn, one] of this.guests.entries()) {
        this.sendOff(one, turn * 420);
      }
    }
    let staying = 0;
    let going = 0;
    for (const one of fresh) {
      const seat = SEATING[one.family]?.indexOf(one.index) ?? -1;
      const spot = seats[seat];
      if (spot) {
        const from = Crew.here(one);
        one.role = "guest";
        one.legs = [bounce(from.at, from.base ?? null), ...journey(from, spot)];
        one.age = -800 - staying * 430;
        one.spot = spot;
        staying += 1;
      } else {
        this.sendOff(one, 900 + going * 820);
        going += 1;
      }
      one.trick = Infinity;
    }
  }

  /** Its place, or the point of its way it has reached. */
  private static here(one: Critter): Spot {
    if (one.legs === null || one.age < 0) {
      const at = one.legs?.[0]?.from;
      return at ? { ...one.spot, at } : one.spot;
    }
    const { at, base } = poseAt(one.legs, one.age);
    return base === null
      ? { at }
      : { at, base, up: [[at[0], Math.max(at[1], LANDING[1])]] };
  }

  private sendOff(one: Critter, wait: number) {
    const { view } = this.scene ?? {};
    if (!view) {
      return;
    }
    const from = Crew.here(one);
    const foot = footOf(from);
    const isLeft = foot[0] - view.x < view.width * 0.62;
    const line = wayBack(from);
    const [, y] = line.at(-1) ?? foot;
    // The camera goes back to the lever meanwhile, so the left edge is there.
    const gate = Math.min(view.x, WEST) - 60;
    const out: Point = [isLeft ? gate : view.x + view.width + 60, y];
    one.role = "leaving";
    one.trick = Infinity;
    one.legs = [
      bounce(from.at, from.base ?? null),
      ...descend(from),
      ...hops([foot, ...line, out]),
    ];
    one.age = -wait;
  }

  /** Everyone at once, for a page without motion. */
  public settle(family: number, isHere: boolean, before: number | null) {
    const { scene } = this;
    if (!scene) {
      return;
    }
    const places = placesFor(scene.frame, scene.isPhone, true);
    // The seven need the ground next to the wizard for themselves.
    this.critters =
      before === null
        ? []
        : this.audience(before).filter(
            ({ spot: { at } }) =>
              !places.some(
                (own) => Math.hypot(own.at[0] - at[0], own.at[1] - at[1]) < 36
              )
          );
    if (isHere) {
      for (const [index, spot] of places.entries()) {
        const one = Crew.create(family, index, "fresh", spot);
        one.trick = scene.isPhone && STAGGER.has(index) ? Infinity : PEAK;
        this.critters.push(one);
      }
    }
  }

  /** All of them hold the best moment of their trick. */
  public pose() {
    for (const one of this.critters.filter(isHome)) {
      one.trick = PEAK;
    }
  }

  /** The trick goes round, from left to right. */
  public wave(span: number) {
    const present = this.critters
      .filter((one) => isHome(one) && one.role !== "leaving")
      .toSorted((a, b) => a.spot.at[0] - b.spot.at[0]);
    for (const [turn, one] of present.entries()) {
      one.trick = -(turn * span) / Math.max(1, present.length - 1);
      one.hasAnswered = true;
    }
  }

  /** One does its trick at once; those around it look, and one answers. */
  public perform(one: Critter) {
    if (!isHome(one)) {
      return;
    }
    one.trick = 0;
    one.hasAnswered = false;
    this.turnTo(one.spot.at, 84);
  }

  private turnTo([x, y]: Point, reach: number) {
    for (const one of this.critters) {
      const [ownX, ownY] = one.spot.at;
      const gap = Math.hypot(ownX - x, ownY - y);
      if (isHome(one) && gap > 4 && gap < reach) {
        one.glance = { x, left: GLANCE };
      }
    }
  }

  /** Everyone looks at the new one, and the nearest onlookers jump for it. */
  private greet() {
    this.turnTo(LANDING, 400);
    const [x, y] = LANDING;
    const nearest = this.guests
      .filter(isIdle)
      .toSorted(
        ({ spot: { at: a } }, { spot: { at: b } }) =>
          Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y)
      );
    for (const [turn, one] of nearest.slice(0, 3).entries()) {
      one.legs = [bounce(one.spot.at, one.spot.base ?? null)];
      one.age = -turn * 130;
    }
  }

  public step(past: number, isPosing: boolean, effects: Effects) {
    const { view, time } = this.scene ?? {};
    if (!view || time === undefined) {
      return;
    }
    for (const one of this.critters) {
      const before = one.age;
      one.age += past;
      one.trick += isPosing && one.trick >= 0 ? 0 : past;
      if (one.glance) {
        one.glance.left -= past;
        one.glance = one.glance.left > 0 ? one.glance : null;
      }
      this.moveOn(one, before, time, effects);
      this.answer(one);
    }
    this.critters = this.critters.filter(
      (one) =>
        one.role !== "leaving" ||
        (one.legs !== null && !poseAt(one.legs, one.age).isDone)
    );
    if (!isPosing) {
      this.entertain(past);
    }
  }

  private moveOn(one: Critter, before: number, time: number, effects: Effects) {
    const { legs, age } = one;
    if (!legs || age < 0) {
      return;
    }
    const pose = poseAt(legs, age);
    const landed = pose.done > poseAt(legs, Math.max(0, before)).done;
    const leg = pose.done > 0 ? legs.at(pose.done - 1) : undefined;
    if (landed && leg !== undefined && leg.lift > 0) {
      const isBig = leg.lift > 20 || leg.to === LANDING;
      effects.burst(leg.to[0], leg.to[1] - 1, time, {
        count: isBig ? 12 : 3,
        colours: ["#cfc3ee", "#8f7fc4", "#ffffff"],
        speed: isBig ? 42 : 18,
        lift: isBig ? 12 : 6,
        pull: 60,
        life: isBig ? 520 : 340,
        spread: [isBig ? 13 : 9, 1],
      });
      if (leg.to === LANDING) {
        this.greet();
      }
    }
    if (pose.isDone && one.role !== "leaving") {
      const isBounce = legs.length === 1;
      one.legs = null;
      one.age = 0;
      // One of the seven says hello with its own trick.
      if (one.role === "fresh" && !isBounce) {
        one.trick = -140;
        one.hasAnswered = false;
      }
    }
  }

  /** At its best moment a trick sets off the one that belongs to it. */
  private answer(one: Critter) {
    if (one.hasAnswered || one.trick < PEAK) {
      return;
    }
    one.hasAnswered = true;
    const partner = ANSWERS[one.family]?.[one.index];
    const other = this.critters.find(
      ({ family, index, role }) =>
        family === one.family && index === partner && role === one.role
    );
    if (other && isIdle(other)) {
      const [x] = one.spot.at;
      other.glance = { x, left: GLANCE + 700 };
      other.trick = -260;
    }
  }

  /** Nobody stands about: now and then one of them shows what it can do. */
  private entertain(past: number) {
    this.solo += past;
    this.calm += past;
    if (this.solo > SOLO) {
      this.solo = 0;
      this.turn += 1;
      const ready = this.fresh.filter((one) => isIdle(one) && one.age > 2600);
      const one = ready.at((this.turn * 3) % Math.max(1, ready.length));
      if (one) {
        this.perform(one);
      }
    }
    if (this.calm > CALM) {
      this.calm = 0;
      const ready = this.guests.filter(isIdle);
      const one = ready.at(this.turn % Math.max(1, ready.length));
      if (one) {
        this.perform(one);
      }
    }
  }

  private static poseOf(one: Critter) {
    if (one.legs) {
      const pose = poseAt(one.legs, Math.max(0, one.age));
      return one.age < 0 ? { ...pose, frame: null } : pose;
    }
    const { at, base = null } = one.spot;
    return { at, base, lift: 0, frame: null, way: 0 };
  }

  /** The piece at a point of the map. */
  public at(x: number, y: number) {
    let found: Critter | null = null;
    let front = -Infinity;
    for (const one of this.critters) {
      const { at, base } = Crew.poseOf(one);
      const row = base ?? at[1];
      const isHit = Math.abs(x - at[0]) < 23 && y < at[1] + 4 && y > at[1] - 48;
      if (isHit && row > front) {
        found = one;
        front = row;
      }
    }
    return found;
  }

  /** Name of a piece and the point over its head. */
  public nameOf(one: Critter) {
    const { at, lift } = Crew.poseOf(one);
    return this.critters.includes(one)
      ? {
          name: RECIPES[one.family]?.pieces[one.index] ?? "",
          at: [at[0], at[1] - 54 - lift] satisfies Point,
        }
      : null;
  }

  public actors(
    sheets: ReadonlyMap<number, Picture>,
    view: View,
    clock: number,
    pointed: Critter | null
  ) {
    return this.critters.flatMap((one) => {
      const sheet = sheets.get(one.family);
      if (!sheet) {
        return [];
      }
      const pose = Crew.poseOf(one);
      const [x, y] = pose.at;
      return [
        {
          base: pose.base ?? y,
          draw: (context: Context) => {
            const left = Math.round(x - view.x);
            const foot = Math.round(y - view.y);
            Crew.shade(context, pose.base, pose.lift, left, foot);
            const float = isMoth(one)
              ? Math.round(3 + Math.sin(clock / 430) * 3)
              : 0;
            // Under the pointer it bounces, waiting to be asked.
            const keen =
              pointed === one && pose.frame === null
                ? ([0, 2, 4, 2][Math.floor(clock / 90) % 4] ?? 0)
                : 0;
            const { u, size } = Crew.cellOf(one, pose.frame, clock);
            const top = foot - size + 4 - Math.round(pose.lift) - float - keen;
            context.save();
            context.translate(left, top);
            if (Crew.isMirrored(one, pose.way, x)) {
              context.scale(-1, 1);
            }
            const row = one.index * ROW;
            context.drawImage(
              sheet,
              u,
              row,
              size,
              size,
              -size / 2,
              0,
              size,
              size
            );
            context.restore();
          },
        },
      ];
    });
  }

  private static cellOf(one: Critter, frame: number | null, clock: number) {
    if (frame !== null) {
      return hopCell(frame);
    }
    return one.trick >= 0 && one.trick < TRICK_TIME
      ? trickCell(one.trick)
      : idleCell(clock, seedOf(one));
  }

  /** All are drawn looking to the right. */
  private static isMirrored(one: Critter, way: number, x: number) {
    if (way !== 0) {
      return way < 0;
    }
    if (one.glance) {
      return one.glance.x < x;
    }
    return x > 330 || (one.role === "fresh" && one.index === 5);
  }

  /** Small, on the ground, and smaller still while it is in the air. */
  private static shade(
    context: Context,
    base: number | null,
    lift: number,
    left: number,
    foot: number
  ) {
    if (base !== null) {
      return;
    }
    const half = 16 - Math.min(6, Math.round(lift / 3));
    context.fillStyle = "rgba(12, 10, 34, 0.4)";
    context.fillRect(left - half, foot - 2, half * 2, 4);
    context.fillRect(left - half + 4, foot - 3, half * 2 - 8, 6);
  }
}
