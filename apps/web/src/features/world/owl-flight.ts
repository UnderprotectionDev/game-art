import type { Play } from "./choices";
import { FRAMES, LEAP, lengthOf, poseOf } from "./owl-clips";
import type { Clip } from "./owl-clips";
import { CLAWS } from "./owl-wings";
import type { Point } from "./route";

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share;

/** Free art pixels round the place of the owl in the air. */
export interface Room {
  up: number;
  down: number;
  right: number;
}

/** Where the owl flies in the sky, clear of the title and of the panel. */
export function skyPlace(width: number, height: number) {
  const isNarrow = width < 300;
  // The panel covers the foot of the screen.
  const isLow = height < 330;
  const share = isLow ? 0.6 : 0.76;
  const floor = height * (isNarrow ? 0.5 : share);
  const home: Point = [
    width * (isNarrow ? 0.58 : 0.6),
    Math.min(height * 0.4, floor * 0.62),
  ];
  const room: Room = {
    up: Math.max(20, home[1] - (isNarrow ? 66 : 56)),
    down: Math.max(16, floor - home[1] - 26),
    right: Math.min(96, width * 0.92 - home[0] - 32),
  };
  return { home, room };
}

/** What the owl does right now, for everything in the sky that answers it. */
export interface OwlNow {
  clip: Clip;
  frame: number;
  /** Way from its place in the air, in art pixels. */
  x: number;
  y: number;
  /** 0 in the air, 1 on the perch. */
  perch: number;
  /** Frame of the clip editor to mark; -1 until the picked clip begins. */
  marked: number;
}

type Way = [x: number, y: number, perch: number];
type Path = (t: number, room: Room) => Way;
interface Step {
  clip: Clip;
  /** First and last drawing, when it is not the whole clip. */
  from?: number;
  until?: number;
  path?: Path;
  /** Leads from one clip to another; the clip editor does not count it. */
  isLink?: boolean;
}

const DROP = 84;
const dropOf = (room: Room) => Math.min(DROP, room.down);
const AIR: Path = () => [0, 0, 0];
/** How each clip moves through the air; every one starts where it ends. */
const PATHS: Partial<Record<Clip, Path>> = {
  // A gust carries it back up.
  glide: (t, { down }) => [
    Math.sin(t * Math.PI) * 10,
    Math.sin(t * Math.PI) ** 2 * Math.min(18, down),
    0,
  ],
  carry: (t) => [0, Math.sin(t * Math.PI * 2 + 0.6) * 3, 0],
  dive: (t, room) => {
    // A small hop, the fall, and the pull out of it.
    const hop = Math.sin(clamp(t / 0.2) * Math.PI) * 7;
    const fall = smooth(clamp((t - 0.12) / 0.66));
    const pull = smooth(clamp((t - 0.78) / 0.22)) * 0.2;
    return [smooth(t) * 46, (fall - pull) * dropOf(room) - hop, 0];
  },
  // The drawings turn by a twelfth each, and so does the circle.
  loop: (t, { up }) => {
    const radius = Math.min(38, up / 2);
    const angle = t * Math.PI * 2;
    return [Math.sin(angle) * radius, (Math.cos(angle) - 1) * radius, 0];
  },
  roll: (t) => [Math.sin(t * Math.PI) * 22, -Math.sin(t * Math.PI * 2) * 7, 0],
  land: (t) => [0, 0, smooth(clamp(t / 0.86))],
  takeoff: (t) => [0, 0, 1 - smooth(clamp((t - 0.22) / 0.78))],
  ice: (t) => [-Math.sin(t * Math.PI) * 6, -Math.sin(t * Math.PI) * 8, 0],
  rest: () => [0, 0, 1],
};
const climb: Path = (t, room) => [
  46 * (1 - smooth(t)),
  dropOf(room) * 0.8 * (1 - smooth(t)),
  0,
];
/** Clips that need a way back run through it before they start again. */
const SCRIPTS: Partial<Record<Clip, Step[]>> = {
  dive: [{ clip: "dive" }, { clip: "fly", from: 2, path: climb, isLink: true }],
  land: [
    { clip: "land" },
    { clip: "rest", isLink: true },
    { clip: "rest", isLink: true },
    { clip: "takeoff", isLink: true },
    { clip: "fly", from: 8, isLink: true },
    { clip: "fly", isLink: true },
  ],
  takeoff: [
    { clip: "takeoff" },
    { clip: "fly", from: 8, isLink: true },
    { clip: "fly", isLink: true },
    { clip: "land", isLink: true },
    { clip: "rest", isLink: true },
    { clip: "rest", isLink: true },
  ],
};
const scriptOf = (clip: Clip) => SCRIPTS[clip] ?? [{ clip }];

/** These share one wing beat, so one can take over from the other mid-air. */
const BEATS = new Set<Clip>(["fly", "carry", "hoot"]);
/** Frames of `fly` with the wings of a clip's first and last drawing. */
const LEVEL = [2, 10];
const FIRST: Partial<Record<Clip, number[]>> = {
  glide: LEVEL,
  dive: LEVEL,
  roll: LEVEL,
  land: LEVEL,
  blink: LEVEL,
  ice: [7],
};
const LAST: Partial<Record<Clip, number[]>> = {
  glide: LEVEL,
  dive: LEVEL,
  roll: LEVEL,
  blink: LEVEL,
  ice: [8],
  takeoff: [8],
};

/** The shortest piece of a wing beat between two clips. */
function flaps(from: Clip, to: Clip): Step[] {
  let best = { at: 0, count: FRAMES };
  for (const at of LAST[from] ?? [0]) {
    for (const end of FIRST[to] ?? [0]) {
      const count = (end - at + FRAMES) % FRAMES;
      if (count < best.count) {
        best = { at, count };
      }
    }
  }
  const { at, count } = best;
  const link = { clip: "fly", isLink: true } as const;
  if (count === 0) {
    return [];
  }
  return at + count <= FRAMES
    ? [{ ...link, from: at, until: at + count }]
    : [
        { ...link, from: at },
        { ...link, until: at + count - FRAMES },
      ];
}

/** Brings the owl from the end of one clip to the start of another. */
function bridge(from: Clip, to: Clip): Step[] {
  const isDown = from === "land" || from === "rest";
  const startsDown = to === "rest" || to === "takeoff";
  if (isDown) {
    return startsDown
      ? []
      : [{ clip: "takeoff", isLink: true }, ...flaps("takeoff", to)];
  }
  return startsDown
    ? [...flaps(from, "land"), { clip: "land", isLink: true }]
    : flaps(from, to);
}

interface Now {
  /** Milliseconds since the last picture. */
  past: number;
  still: boolean;
  play: Play;
  room: Room;
}

/**
 * Plays the picked clip in the air: the drawing, and the way the body takes
 * with it. A new pick waits for the end of the beat, so no wing ever jumps.
 */
export class OwlFlight {
  private script: Clip = "fly";
  private step: Step = { clip: "fly" };
  private queue: Step[] = [];
  private beat = 0;
  private clock = 0;
  /** The end of the last blink: the far place, or its own. */
  private isAway = false;
  /** What is left of a cut in the way; it fades within a moment. */
  private lag: Way = [0, 0, 0];
  private way: Way = [0, 0, 0];
  private marked = -1;
  private stunt: Clip | null = null;

  /** One loop on top of whatever is played, for a click on the sky. */
  public trick() {
    this.stunt = "loop";
  }

  public follow({ past, still, play, room }: Now): OwlNow {
    const held = play.frame ?? (still ? poseOf(play.clip) : null);
    let isCut = false;
    if (held === null) {
      isCut = this.run(play, past);
    } else {
      isCut = this.step.clip !== play.clip || Math.floor(this.beat) !== held;
      this.hold(play.clip, held);
    }
    if (this.isAway && this.step.clip !== "blink") {
      this.isAway = false;
      isCut = true;
    }
    const goal = this.goal(room);
    if (isCut) {
      this.lag = [
        this.way[0] - goal[0],
        this.way[1] - goal[1],
        this.way[2] - goal[2],
      ];
    }
    const rest = still ? 0 : Math.exp(-past / 210);
    const fade = (value: number) =>
      Math.abs(value) < 0.004 ? 0 : value * rest;
    this.lag = [fade(this.lag[0]), fade(this.lag[1]), fade(this.lag[2])];
    this.way = [
      goal[0] + this.lag[0],
      goal[1] + this.lag[1],
      goal[2] + this.lag[2],
    ];
    const perch = clamp(this.way[2]);
    const { clip } = this.step;
    // The wind rocks it, unless a frame is held.
    const sway = still ? 0 : 1 - perch;
    return {
      clip,
      frame: Math.min(lengthOf(clip) - 1, Math.floor(this.beat)),
      x: this.way[0] + Math.sin(this.clock / 910) * 8 * sway,
      y: this.way[1] + Math.sin(this.clock / 430) * 5 * sway,
      perch,
      marked: this.marked,
    };
  }

  private hold(clip: Clip, frame: number) {
    if (this.script !== clip || this.step.clip !== clip) {
      this.script = clip;
      const [first, ...others] = scriptOf(clip);
      this.step = first ?? { clip };
      this.queue = [...others];
    }
    this.stunt = null;
    this.beat = frame;
    this.marked = frame;
  }

  /** Moves the clip on; true when the way makes a jump. */
  private run(play: Play, past: number) {
    const want = this.stunt ?? play.clip;
    const isWaiting = want !== this.script;
    this.clock += past;
    if (play.clip !== this.script) {
      this.marked = -1;
    }
    let isCut = false;
    if (isWaiting && BEATS.has(want) && BEATS.has(this.step.clip)) {
      this.step = { clip: want };
      this.script = want;
      this.queue = [];
      this.marked = -1;
      isCut = true;
    }
    const isLink = this.step.isLink === true;
    let rate = 1;
    if (want !== this.script) {
      rate = 1.9;
    } else if (isLink) {
      rate = this.step.clip === "rest" ? 0.5 : 1.25;
    }
    this.beat += (past / 1000) * play.speed * rate;
    const end = this.step.until ?? lengthOf(this.step.clip);
    if (this.beat >= end) {
      const over = this.beat - end;
      this.next(play);
      this.beat = Math.min(
        (this.step.from ?? 0) + over,
        lengthOf(this.step.clip) - 0.01
      );
      isCut = true;
    }
    if (this.step.isLink !== true && this.script === play.clip) {
      this.marked = Math.floor(this.beat);
    }
    return isCut;
  }

  private next(play: Play) {
    const last = this.step.clip;
    if (last === "blink") {
      this.isAway = !this.isAway;
    }
    if (this.queue.length === 0 && this.script === this.stunt) {
      this.stunt = null;
    }
    const want = this.stunt ?? play.clip;
    if (want !== this.script) {
      this.script = want;
      this.marked = -1;
      this.queue = [...bridge(last, want), ...scriptOf(want)];
    } else if (this.queue.length === 0) {
      this.queue = [...scriptOf(want)];
    }
    this.step = this.queue.shift() ?? { clip: want };
  }

  private goal(room: Room): Way {
    const { clip, path } = this.step;
    const from = this.step.from ?? 0;
    const span = (this.step.until ?? lengthOf(clip)) - from;
    if (clip === "blink") {
      const isThere = this.isAway !== this.beat >= LEAP.to;
      return isThere ? [room.right, -Math.min(30, room.up), 0] : [0, 0, 0];
    }
    // A clip that is held starts at its own first frame, a link at `from`.
    const t = clamp((this.beat - from) / span);
    return (path ?? PATHS[clip] ?? AIR)(t, room);
  }
}

/** Puts the owl of the sky between its place in the air and its perch. */
export function placeOwl(now: OwlNow, home: Point, perch: Point): Point {
  const isDown = now.clip === "rest";
  return [
    mix(home[0] + now.x, perch[0], now.perch),
    mix(home[1] + now.y, perch[1] + (isDown ? 0 : CLAWS), now.perch),
  ];
}
