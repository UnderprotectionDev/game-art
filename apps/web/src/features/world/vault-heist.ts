/** Rows of a thief in `thieves.webp`; every hood has its own copy. */
export const THIEF = {
  sneak: { row: 0, frames: 8, pace: 130 },
  fill: { row: 1, frames: 8, pace: 120 },
  freeze: { row: 2, frames: 8, pace: 60 },
  flee: { row: 3, frames: 6, pace: 75 },
  hit: { row: 4, frames: 6, pace: 150 },
  bare: { row: 5, frames: 6, pace: 75 },
};
export type ThiefAct = "wait" | keyof typeof THIEF | "gone";

export interface Thief {
  x: number;
  depth: number;
  act: ThiefAct;
  /** When the act began. */
  since: number;
  hood: number;
  frame: number;
  isLeft: boolean;
}

export interface HeistEvent {
  kind: "peek" | "wake" | "coin" | "sack";
  x: number;
  depth: number;
}

/** What makes the three of them different people. */
const ROLES = [
  { hood: 0, delay: 0, speed: 44, depth: 40, start: 0, wit: 60, pace: 1 },
  {
    hood: 1,
    delay: 1300,
    speed: 53,
    depth: 56,
    start: 3,
    wit: 190,
    pace: 1.25,
  },
  { hood: 2, delay: 2500, speed: 64, depth: 48, start: 5, wit: 340, pace: 0.8 },
];
/** Frame with both hands up; the frames after it lead back. */
const STATUE = 4;
const FLEE = 118;
const WORK = 2700;
const AGAIN = 2100;
const HIT = THIEF.hit.frames * THIEF.hit.pace;
const DROP = 170;

type Role = (typeof ROLES)[number];

/** Three thieves, one sleeping dragon. Knows nothing of drawing. */
export class Heist {
  public thieves: Thief[] = [];
  private places: number[] = [];
  private startedAt = 0;
  private stage: "come" | "work" | "again" | "run" | "over" = "over";
  /** When all of them were at work without a disturbance. */
  private calmAt = 0;
  private peeks = 0;
  private wasOpen = false;
  /** When the eye last opened or closed. */
  private turnedAt = 0;
  private droppedAt: number[] = [];
  private events: HeistEvent[] = [];

  public get isOver() {
    return this.stage === "over";
  }

  /** `places` are the spots where the three of them fill their sacks. */
  public start(time: number, places: number[]) {
    this.places = places;
    this.startedAt = time;
    this.stage = "come";
    this.peeks = 0;
    this.wasOpen = false;
    this.droppedAt = ROLES.map(() => time);
    this.thieves = ROLES.map(({ hood, depth }) => ({
      x: -26,
      depth,
      act: "wait",
      since: time,
      hood,
      frame: 0,
      isLeft: false,
    }));
  }

  /** Everybody caught in the act, for a picture that does not move. */
  public pose(places: number[]) {
    this.thieves = ROLES.map(({ hood, depth }, index) => ({
      x: places[index] ?? 0,
      depth,
      act: index === 1 ? "fill" : "freeze",
      since: 0,
      hood,
      frame: index === 1 ? 3 : STATUE,
      isLeft: index === 0,
    }));
  }

  /** The others get away; the one who was hit lets go of the sack. */
  public hit(index: number, time: number) {
    const thief = index < 0 ? undefined : this.thieves.at(index);
    if (!thief || !Heist.canBeHit(thief)) {
      return false;
    }
    thief.act = "hit";
    thief.since = time;
    this.events.push({ kind: "sack", x: thief.x, depth: thief.depth });
    return true;
  }

  public static canBeHit({ act }: Thief) {
    return act !== "wait" && act !== "gone" && act !== "hit" && act !== "bare";
  }

  public update(time: number, past: number, isEyeOpen: boolean) {
    this.events = this.stage === "over" ? [] : this.events;
    if (this.stage === "over") {
      return this.events;
    }
    if (isEyeOpen !== this.wasOpen) {
      this.wasOpen = isEyeOpen;
      this.turnedAt = time;
    }
    for (const [index, thief] of this.thieves.entries()) {
      const role = ROLES.at(index);
      if (role) {
        this.move(thief, role, index, { time, past: past / 1000 });
      }
    }
    this.direct(time);
    const { events } = this;
    this.events = [];
    return events;
  }

  /** Lets the dragon stir at the worst moment, twice. */
  private direct(time: number) {
    const busy = this.thieves.filter(
      ({ act }) => act !== "gone" && act !== "bare" && act !== "hit"
    );
    const isCalm = busy.every(({ act }) => act === "fill");
    if (this.thieves.every(({ act }) => act === "gone")) {
      this.stage = "over";
      return;
    }
    if (!isCalm || this.stage === "run") {
      this.calmAt = time;
      return;
    }
    const rest = this.peeks === 0 ? WORK : AGAIN;
    if (busy.length > 0 && time - this.calmAt > rest) {
      this.calmAt = time;
      const [loud = busy[0]] = busy;
      const at = { x: loud?.x ?? 0, depth: loud?.depth ?? 0 };
      if (this.peeks === 0) {
        this.peeks = 1;
        this.stage = "again";
        this.events.push({ kind: "peek", ...at });
      } else {
        // One coin too many.
        this.stage = "run";
        this.turnedAt = time;
        this.events.push({ kind: "coin", ...at }, { kind: "wake", ...at });
      }
    }
  }

  private move(
    thief: Thief,
    role: Role,
    index: number,
    clock: { time: number; past: number }
  ) {
    const { time, past } = clock;
    const { act } = thief;
    if (act === "wait") {
      if (time - this.startedAt > role.delay) {
        Heist.turn(thief, "sneak", time);
      }
    } else if (act === "sneak") {
      this.sneak(thief, role, this.places[index] ?? 0, { time, past });
    } else if (act === "fill") {
      this.work(thief, role, time);
    } else if (act === "freeze") {
      this.stand(thief, role, time);
    } else if (act === "hit") {
      const age = time - thief.since;
      thief.frame = Math.min(5, Math.floor(age / THIEF.hit.pace));
      if (age > HIT) {
        Heist.turn(thief, "bare", time);
      }
    } else {
      this.run(thief, index, clock);
    }
  }

  private sneak(
    thief: Thief,
    role: Role,
    place: number,
    { time, past }: { time: number; past: number }
  ) {
    if (this.isStartled(role, time)) {
      Heist.turn(thief, "freeze", time);
      return;
    }
    thief.x = Math.min(place, thief.x + role.speed * past);
    thief.frame = Heist.frame("sneak", time - thief.since, role);
    if (thief.x === place) {
      Heist.turn(thief, "fill", time);
    }
  }

  private work(thief: Thief, role: Role, time: number) {
    thief.frame = Heist.frame("fill", time - thief.since, role);
    if (this.stage === "run") {
      if (time - this.turnedAt > 520 + role.wit) {
        Heist.turn(thief, "flee", time);
      }
    } else if (this.isStartled(role, time)) {
      Heist.turn(thief, "freeze", time);
    }
  }

  /** Still as a statue while the eye is open, then a slow breath out. */
  private stand(thief: Thief, role: Role, time: number) {
    const { pace, frames } = THIEF.freeze;
    if (this.wasOpen) {
      const up = Math.floor((time - thief.since) / pace);
      thief.frame = Math.min(STATUE, up);
      return;
    }
    const calm = time - this.turnedAt - 380 - role.wit * 2;
    if (calm < 0) {
      thief.frame = STATUE;
      return;
    }
    thief.frame = Math.min(frames - 1, STATUE + 1 + Math.floor(calm / 130));
    if (calm > 520) {
      const isThere = thief.x >= (this.places[this.indexOf(thief)] ?? 0);
      Heist.turn(thief, isThere ? "fill" : "sneak", time);
    }
  }

  private run(
    thief: Thief,
    index: number,
    { time, past }: { time: number; past: number }
  ) {
    const { act } = thief;
    if (act !== "flee" && act !== "bare") {
      return;
    }
    thief.isLeft = true;
    thief.x -= FLEE * (1 + index * 0.09) * past;
    thief.frame =
      Math.floor((time - thief.since) / THIEF[act].pace) % THIEF[act].frames;
    if (act === "flee" && time - (this.droppedAt[index] ?? 0) > DROP) {
      this.droppedAt[index] = time;
      this.events.push({ kind: "coin", x: thief.x + 12, depth: thief.depth });
    }
    if (thief.x < -30) {
      thief.act = "gone";
    }
  }

  private indexOf(thief: Thief) {
    return this.thieves.indexOf(thief);
  }

  private isStartled({ wit }: Role, time: number) {
    return this.wasOpen && time - this.turnedAt >= wit;
  }

  private static frame(act: "sneak" | "fill", age: number, role: Role) {
    const { pace, frames } = THIEF[act];
    return (Math.floor((age * role.pace) / pace) + role.start) % frames;
  }

  private static turn(thief: Thief, act: ThiefAct, time: number) {
    thief.act = act;
    thief.since = time;
    if (act === "freeze") {
      thief.frame = 0;
    }
  }
}
