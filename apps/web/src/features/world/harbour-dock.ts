import {
  clamp,
  drawBurst,
  drawCrate,
  drawGoods,
  easeOut,
  loop,
  mix,
  put,
  putFlipped,
} from "./harbour-art";
import type { Box, Context, HarbourArt } from "./harbour-art";
import { DECK, DOCK, SPOT } from "./harbour-layout";
import type { Layout, Rect } from "./harbour-layout";
import { DROPPED, HOOKED, SECOND, stepAt, workerAt } from "./harbour-run";
import type { Run } from "./harbour-run";
import type { Picture } from "./images";

const BASE: Box = { u: 571, v: 130, ...DOCK };
const CRANE: Box = { u: 0, v: 506, w: 66, h: 50 };
const BEACON: Box = { u: 808, v: 333, w: 32, h: 24 };
const WORKER: Box = { u: 528, v: 510, w: 40, h: 40 };
const POSE = { carry: 0, walk: 1, wave: 2, pull: 3, sleep: 4, stamp: 5 };
/** Tip of the hook in every drawing of the crane, from the dock's corner. */
const HOOK = [
  [123, 73],
  [130, 74],
  [145, 76],
  [159, 69],
  [157, 69],
  [139, 75],
  [126, 73],
  [121, 70],
] as const;
/** Whoever has nothing to do still breathes, each in a time of their own. */
const breath = (time: number, index: number) =>
  loop(time + index * 370, 620, 2);
/** Milliseconds of an answer to a click. */
const JOY = 1300;

/** Everyone on the dock who answers a click, from the dock's corner. */
const PARTS = {
  Lighthouse: { x: 4, y: 34, w: 32, h: 36 },
  Crane: { x: 56, y: 32, w: 96, h: 50 },
  "Harbour master": { x: 17, y: 72, w: 32, h: 34 },
  Sleeper: { x: 126, y: 70, w: 26, h: 30 },
  Docker: { x: 181, y: 68, w: 28, h: 34 },
} satisfies Record<string, Rect>;
export type Part = keyof typeof PARTS;
const NAMES = Object.keys(PARTS).filter((name): name is Part => name in PARTS);

/** What the crew needs to know of the ship and the time. */
interface Shift {
  run: Run | null;
  /** The owl that goes on board. */
  owl: Picture;
  time: number;
  /** Milliseconds since a ship cast off, for the farewell. */
  farewell: number;
}

export function drawWorker(
  context: Context,
  { port }: HarbourArt,
  pose: keyof typeof POSE,
  frame: number,
  x: number,
  y: number,
  isLeft = false
) {
  const cut = { ...WORKER, v: WORKER.v + POSE[pose] * WORKER.h };
  const draw = isLeft ? putFlipped : put;
  draw(context, port, cut, x - 20, y - 39, frame);
}

/** Art that leaves the panel and lands in an open crate. */
export function drawFill(
  context: Context,
  art: HarbourArt,
  run: Pick<Run, "format" | "from">,
  owl: Picture,
  index: number,
  share: number,
  x: number,
  y: number
) {
  const [fromX, fromY] = run.from ?? [x + 30, y + 130];
  const left = mix(fromX, x, share);
  const lift = Math.sin(Math.sqrt(share) * Math.PI) * 26;
  const top = mix(fromY + 30, y - 12, easeOut(share)) - lift;
  context.save();
  context.beginPath();
  // It sinks into the crate: nothing shows below the rim any more.
  const floor = share > 0.55 ? y - 14 : 4000;
  context.rect(0, 0, 4000, floor);
  context.clip();
  const sink = share > 0.8 ? (share - 0.8) * 200 : 0;
  drawGoods(context, art, run.format, owl, index, left, top + sink);
  context.restore();
}

/** The pier with its crane, its lighthouse and everybody who works there. */
export class Dock {
  private readonly touched = new Map<Part, number>();

  /** Who stands at a point of the screen. */
  public static under(
    [x, y]: readonly [number, number],
    { dock }: Layout
  ): (Rect & { name: Part }) | null {
    if (!dock) {
      return null;
    }
    const spots = NAMES.toReversed();
    for (const name of spots) {
      const box = PARTS[name];
      const left = dock.x + box.x;
      const top = dock.y + box.y;
      const isIn = x >= left && x < left + box.w && y >= top && y < top + box.h;
      if (isIn) {
        return { ...box, x: left, y: top, name };
      }
    }
    return null;
  }

  public touch(part: Part, time: number) {
    this.touched.set(part, time);
  }
  private joy(part: Part, time: number) {
    return time - (this.touched.get(part) ?? -1e6);
  }

  public draw(
    context: Context,
    art: HarbourArt,
    { x, y }: { x: number; y: number },
    shift: Shift
  ) {
    const { time, run } = shift;
    const { port } = art;
    const at = (left: number, top: number) => [x + left, y + top] as const;
    put(context, port, BASE, x, y);
    const light = this.joy("Lighthouse", time);
    const turn = loop(time, light < JOY ? 45 : 170, 8);
    put(context, port, BEACON, x + 4, y + 33, turn);
    const [lampX, lampY] = at(20, 46);
    drawBurst(
      context,
      art,
      "star",
      lampX,
      lampY,
      (light % 450) / 450 + (light < JOY ? 0 : 1)
    );
    const hook = this.hookAt(run, time);
    put(context, port, CRANE, x + 100, y + 30, hook);
    this.drawIdlers(context, art, x, y, shift);
    if (run && run.sailing === null) {
      Dock.drawLoading(context, art, x, y, shift, run, hook);
    } else {
      // Between two ships they stand where the last crate left them.
      for (const index of [0, 1]) {
        const { x: left } = workerAt(-1000, index);
        Dock.drawWaving(context, art, x + left, y + DECK, shift, index);
      }
    }
    this.drawMaster(context, art, x, y, shift);
  }

  /** Drawing of the crane: it swings a crate out, or it only sways. */
  private hookAt(run: Run | null, time: number) {
    const joy = this.joy("Crane", time);
    if (run && run.sailing === null) {
      for (const index of [0, 1]) {
        const age = run.age - index * SECOND;
        const { stage, share } = stepAt(age);
        if (stage === "swing") {
          return Math.min(3, Math.floor(share * 4));
        }
        if (stage === "drop") {
          return 3;
        }
        if (stage === "aboard" && age < DROPPED + 600) {
          return 4 + Math.min(3, Math.floor((age - DROPPED) / 150));
        }
      }
    }
    if (joy < JOY) {
      return loop(joy, 90, 8);
    }
    return loop(time, 900, 4) === 3 ? 7 : 0;
  }

  private drawIdlers(
    context: Context,
    art: HarbourArt,
    x: number,
    y: number,
    { time, run, farewell }: Shift
  ) {
    const poke = this.joy("Sleeper", time);
    const jump = poke < 400 ? Math.sin((poke / 400) * Math.PI) * 9 : 0;
    const nap = poke < JOY ? loop(time, 70, 8) : loop(time, 230, 8);
    drawWorker(context, art, "sleep", nap, x + SPOT.nap, y + DECK - jump);
    const joy = this.joy("Docker", time);
    const hop = joy < 500 ? Math.sin((joy / 500) * Math.PI) * 10 : 0;
    const isPulling = run?.sailing !== null && farewell < 900;
    const isWaving = farewell < 5200 || joy < JOY;
    const pose = isPulling ? "pull" : "wave";
    const isResting = !isPulling && !isWaving;
    const frame = isResting ? 0 : loop(time, 115, 8);
    drawWorker(
      context,
      art,
      pose,
      frame,
      x + SPOT.end,
      y + DECK - hop + (isResting ? breath(time, 2) : 0)
    );
  }

  private static drawWaving(
    context: Context,
    art: HarbourArt,
    x: number,
    y: number,
    { time, farewell }: Shift,
    index: number
  ) {
    const isWaving = farewell > 400 + index * 300 && farewell < 3600;
    const frame = isWaving ? loop(time + index * 250, 115, 8) : 0;
    const sink = isWaving ? 0 : breath(time, index);
    drawWorker(context, art, "wave", frame, x, y + sink);
  }

  private drawMaster(
    context: Context,
    art: HarbourArt,
    x: number,
    y: number,
    { run, time }: Shift
  ) {
    let frame = loop(time, 1300, 5) === 4 ? 1 : 0;
    for (const index of [0, 1]) {
      const { stage, share } = stepAt((run?.age ?? -1) - index * SECOND);
      if (stage === "stamp" && run?.sailing === null) {
        frame = Math.min(7, Math.floor(share * 8));
      }
    }
    const joy = this.joy("Harbour master", time);
    if (joy < JOY) {
      frame = loop(joy, 90, 8);
    }
    drawWorker(context, art, "stamp", frame, x + SPOT.desk, y + DECK + 4);
  }

  /** The two crates on their way over the pier, each with its docker. */
  private static drawLoading(
    context: Context,
    art: HarbourArt,
    x: number,
    y: number,
    { owl, time }: Shift,
    run: Run,
    hook: number
  ) {
    const { format } = run;
    for (const index of [1, 0]) {
      const age = run.age - index * SECOND;
      const { stage, share } = stepAt(age);
      const worker = workerAt(age, index);
      const pose = worker.pose === "carry" ? "walk" : worker.pose;
      const frame = pose === "walk" ? loop(time, 75, 8) : 0;
      const left = x + worker.x;
      const isWalking = pose === "walk";
      drawWorker(
        context,
        art,
        isWalking ? "walk" : "wave",
        frame,
        left,
        y + DECK + (isWalking ? 0 : breath(time, index)),
        worker.isLeft
      );
      const crate = Dock.crateAt(stage, share, worker.x, hook);
      if (!crate) {
        continue;
      }
      const [crateX, crateY, lid] = crate;
      drawCrate(context, art, format, x + crateX, y + crateY, lid);
      if (stage === "fill") {
        const place = [x + crateX, y + crateY] as const;
        drawFill(context, art, run, owl, index, share, ...place);
      }
      const seal = stage === "stamp" ? (share - 0.55) / 0.45 : -1;
      drawBurst(context, art, "star", x + crateX, y + crateY - 9, seal);
      const landed = stage === "shut" ? share / 0.8 : -1;
      drawBurst(context, art, "star", x + crateX, y + crateY - 18, landed);
    }
  }

  /** Foot of a crate from the dock's corner, and how far its lid is open. */
  private static crateAt(
    stage: ReturnType<typeof stepAt>["stage"],
    share: number,
    worker: number,
    hook: number
  ): [number, number, number] | null {
    if (stage === "waiting" || stage === "aboard" || stage === "drop") {
      return null;
    }
    if (stage === "open" || stage === "fill") {
      const hop = stage === "open" ? (1 - share) * -8 : 0;
      return [SPOT.crate, DECK + 1 + hop, 1];
    }
    if (stage === "shut") {
      return [SPOT.crate, DECK + 1, 1 - share * 1.3];
    }
    if (stage === "lift" || stage === "swing") {
      const [tipX, tipY] = HOOK[hook] ?? HOOK[0];
      const rise = stage === "lift" ? (1 - share) * 4 : 0;
      return [tipX, tipY + 19 + rise, 0];
    }
    if (stage === "stamp") {
      return [SPOT.crate, DECK + 1, 0];
    }
    const bob = Math.round(Math.sin(worker * 0.55));
    return [worker + 9, DECK - 3 + bob, 0];
  }
}

/** Where a crate on board stands, from the corner of its ship. */
export function cargoOf(
  { age }: Run,
  index: number,
  slots: readonly [number, number],
  deck: number
): readonly [number, number] | null {
  const { stage, share } = stepAt(age - index * SECOND);
  if (stage !== "aboard" && stage !== "drop") {
    return null;
  }
  const fall = stage === "drop" ? (1 - share * share) * 7 : 0;
  if (index === 1) {
    return [slots[0], deck - fall];
  }
  // The first crate makes room for the second one.
  const move = clamp((age - SECOND - HOOKED) / 500);
  return [mix(slots[0], slots[1], move), deck - fall];
}
