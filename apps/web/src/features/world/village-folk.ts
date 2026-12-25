import { FOLK } from "./village-art";
import type { Dress } from "./village-art";
import { POT, POTION_DOOR } from "./village-place";

type Context = CanvasRenderingContext2D;
export type Name =
  | "red"
  | "blue"
  | "drummer"
  | "witch"
  | "frog"
  | "baker"
  | "couple"
  | "dog";

/** One line of somebody's evening. */
type Step =
  | { to: number; pace?: number }
  | { stay: number; as: "idle" | "play"; face?: 1 | -1 };

interface Person {
  name: Name;
  /** Row of the sheet. */
  row: number;
  /** Street pixels covered by one round of the eight drawings. */
  stride: number;
  x: number;
  face: 1 | -1;
  walked: number;
  isWalking: boolean;
  isPlaying: boolean;
  plan: Step[];
  step: number;
  /** Where the plan begins again. */
  first: number;
  since: number;
  /** Follows somebody instead of an own plan. */
  after?: { who: Name; gap: number; slack: number };
  /** When the last jump and the last solo began. */
  hop: number;
  solo: number;
  /** Inside a house. */
  isAway: boolean;
}

const PACE = 0.021;
const SOLO = 1700;
const HOP = [0, -2, -4, -5, -5, -4, -2, 0, 0, -1, -3, -4, -3, -1, 0];
/** Whoever has a place of their own stands further back than who passes by. */
const BACK = new Set<Name>(["couple", "drummer", "frog", "baker"]);
const LANE = -4;
/** The place of the witch: beside the pot, her hand over it. */
const STIR = POT + 41;

const stirring: Step[] = [
  { stay: 5200, as: "play", face: -1 },
  { stay: 2600, as: "idle", face: -1 },
];

const person = (
  name: Name,
  row: number,
  x: number,
  stride: number,
  plan: Step[]
): Person => ({
  name,
  row,
  stride,
  x,
  face: 1,
  walked: 0,
  isWalking: false,
  isPlaying: false,
  plan,
  step: 0,
  first: 0,
  since: 0,
  hop: -1e6,
  solo: -1e6,
  isAway: false,
});

/** Everybody in the street, back to front. */
function cast(): Person[] {
  const blue = person("blue", 1, -196, 19, []);
  const dog = person("dog", 7, -240, 34, []);
  blue.after = { who: "red", gap: 31, slack: 5 };
  dog.after = { who: "blue", gap: 36, slack: 40 };
  return [
    person("couple", 6, 200, 26, [
      { stay: 2600, as: "play", face: 1 },
      { to: 214, pace: 0.012 },
      { stay: 2600, as: "play", face: -1 },
      { to: 192, pace: 0.012 },
    ]),
    person("drummer", 2, 70, 20, [
      { stay: 15_000, as: "play", face: 1 },
      { to: -188 },
      { stay: 9000, as: "play", face: 1 },
      { to: 70 },
    ]),
    person("frog", 4, 109, 20, [
      { stay: 14_600, as: "play", face: -1 },
      { to: -150 },
      { stay: 9400, as: "play", face: -1 },
      { to: 109 },
    ]),
    person("witch", 3, STIR, 22, stirring),
    person("baker", 5, 28, 20, [
      { stay: 3800, as: "idle", face: 1 },
      { to: -74 },
      { stay: 2400, as: "idle", face: -1 },
      { to: 28 },
    ]),
    dog,
    blue,
    person("red", 0, -166, 19, [
      { to: -128 },
      { stay: 2400, as: "idle", face: 1 },
      { to: 286 },
      { stay: 2600, as: "idle", face: -1 },
      { to: -236 },
      { stay: 1800, as: "idle", face: 1 },
    ]),
  ];
}

/** One stretch of the way; true when it is done. */
function walk(one: Person, to: number, pace: number, delta: number) {
  const way = to - one.x;
  const step = Math.min(Math.abs(way), pace * delta);
  one.face = way < 0 ? -1 : 1;
  one.x += one.face * step;
  one.walked += step;
  one.isWalking = true;
  one.isPlaying = one.name === "drummer" || one.name === "frog";
  return Math.abs(way) <= step;
}

/** The drawing somebody shows now. */
function frame(one: Person, time: number) {
  if (one.isWalking) {
    return Math.floor((one.walked * 8) / one.stride) % 8;
  }
  if (time - one.solo < SOLO) {
    return Math.floor(time / 60) % 8;
  }
  if (one.isPlaying) {
    return Math.floor(time / 130) % 8;
  }
  // Weight goes from one foot to the other.
  return Math.floor(time / 460 + one.row) % 2 === 0 ? 0 : 7;
}

/** Goes on with the own plan. */
function act(one: Person, time: number, delta: number) {
  const step = one.plan[one.step];
  if (step === undefined) {
    return;
  }
  one.since = one.since === 0 ? time : one.since;
  let isDone = false;
  if ("to" in step) {
    isDone = walk(one, step.to, step.pace ?? PACE, delta);
  } else {
    one.isPlaying = step.as === "play";
    one.face = step.face ?? one.face;
    isDone = time - one.since > step.stay;
  }
  if (isDone) {
    const isLast = one.step === one.plan.length - 1;
    one.step = isLast ? one.first : one.step + 1;
    one.since = time;
  }
}

/** The folk of the street: where they go, and what they do on the way. */
export class Folk {
  readonly people = cast();

  get(name: Name) {
    const found = this.people.find((one) => one.name === name);
    if (!found) {
      throw new Error(`Nobody is called ${name}.`);
    }
    return found;
  }

  /** Everybody jumps, one after the other. */
  cheer(time: number) {
    for (const [index, one] of this.people.entries()) {
      one.hop = time + ((index * 3) % 8) * 70;
    }
  }

  /** The witch goes home, or comes out again. */
  callWitch(isHome: boolean, time: number) {
    const witch = this.get("witch");
    witch.step = 0;
    witch.since = time;
    if (isHome) {
      witch.plan = [
        { to: POTION_DOOR, pace: 0.034 },
        { stay: 1e9, as: "idle", face: 1 },
      ];
    } else {
      witch.isAway = false;
      witch.x = POTION_DOOR;
      witch.plan = [{ to: STIR }, ...stirring];
      witch.first = 1;
    }
  }

  update(time: number, delta: number) {
    for (const one of this.people) {
      one.isWalking = false;
      if (one.after) {
        this.follow(one, delta);
      } else {
        act(one, time, delta);
      }
    }
  }

  private follow(one: Person, delta: number) {
    const { after } = one;
    if (after === undefined) {
      return;
    }
    const lead = this.get(after.who);
    const to = lead.x - lead.face * after.gap;
    const far = Math.abs(to - one.x);
    // The dog waits until the children are well ahead, then runs.
    const isOff = one.isPlaying ? far > 2 : far > after.slack;
    one.isPlaying = isOff;
    if (isOff) {
      const pace = one.name === "dog" ? 0.058 : 0.026;
      walk(one, to, pace, delta);
      one.isPlaying = Math.abs(to - one.x) > 2;
    } else {
      one.face = lead.x < one.x ? -1 : 1;
    }
  }

  at(x: number, y: number) {
    return this.people.findLast(
      (one) =>
        !one.isAway &&
        Math.abs(x - one.x) < 19 &&
        y < 3 &&
        y > (one.name === "dog" ? -30 : -44)
    );
  }

  draw(context: Context, { cast: sheet }: Dress, shift: number, time: number) {
    for (const one of this.people) {
      if (one.isAway) {
        continue;
      }
      const { w, h, top } = FOLK;
      const x = Math.round(one.x) + shift;
      const jump = HOP[Math.floor((time - one.hop) / 45)] ?? 0;
      const isWhirl =
        time - one.solo < SOLO &&
        (one.name === "witch" || one.name === "couple");
      const face =
        isWhirl && Math.floor((time - one.solo) / 170) % 2 === 0
          ? -one.face
          : one.face;
      const lane = BACK.has(one.name) ? LANE : 0;
      const half = (one.name === "dog" ? 12 : 9) + Math.floor(jump / 2);
      context.fillStyle = "rgba(18, 8, 34, 0.42)";
      context.fillRect(x - half, lane - 3, half * 2, 3);
      context.fillRect(x - half - 3, lane - 2, half * 2 + 6, 2);
      context.save();
      context.translate(x, lane + jump);
      context.scale(face, 1);
      context.drawImage(
        sheet,
        frame(one, time) * w,
        top + one.row * h,
        w,
        h,
        -w / 2,
        -h,
        w,
        h
      );
      context.restore();
    }
  }
}
