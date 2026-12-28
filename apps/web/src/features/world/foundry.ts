import type { SlotState } from "./choices";
import { tintColours } from "./colour";
import type { View } from "./draw";
import type { Effects } from "./effects";
import {
  BUBBLE,
  CRUCIBLE,
  drawFrame,
  drawGroundwork,
  drawPiece,
  drawShadow,
  EASEL,
  FORGE,
  GROUND,
  HEAP,
  HEAPS,
  KILN,
  KILNS,
  POOL,
  rimOf,
  SEATS,
  SMOKE,
  SPRING,
  WHEELS,
} from "./foundry-art";
import type { Context, Piece } from "./foundry-art";
import { Cart } from "./foundry-cart";
import { Crew } from "./foundry-crew";
import {
  Batch,
  HATCHLINGS,
  isTouchable,
  pointed,
  REFIRE,
  replay,
  slotStates,
} from "./foundry-state";
import { loadImage } from "./images";
import type { Picture } from "./images";
import { repaint } from "./repaint";
import type { Point } from "./route";

/** Edge and row of the dragonet in `familiars.webp`. */
const BIRD = 64;
const DRAGONET = 5;
/** Rows of the map the town reaches. */
const TOWN = { top: 1510, bottom: 1850 };
/** Crucible, forge and easel: length of a frame, and of the rest after. */
const POUR = { frames: 12, pace: 135, rest: 1900 };
const BREATH = { frames: 8, pace: 145, rest: 500 };
const PAINT = { frames: 12, pace: 430, rest: 4200 };
const PUFF = 95;
/** Screens from this height on have room between the title and the roofs. */
const TALL = 340;
/** A shorter cloud for the others, which is gone before it gets there. */
const LOW = [0, 1, 2, 3, 6, 7];
/** Mouths of the two chimneys of the forge. */
const VENTS: Point[] = [
  [41, 1642],
  [76, 1648],
];
/** A dragonet hops out of its kiln, and later flies away. */
const HATCH = 560;
const FAREWELL = 1500;
const HOP = 380;
const EMBERS = ["#fff0a0", "#ffbe3e", "#f0601c"];
const SOOT = ["#4a3a56", "#2c2036", "#7b6a86"];

/** Colours of the magic brush. */
const CLEAR = ["#f0fdff", "#a8ecff", "#c9a8ff"];

/** Pieces of the baked map the town stands in for, by kind and row. */
const REPLACED: Record<string, number[]> = {
  "lava-rock": [1513, 1573, 1613, 1683],
  "dead-tree": [1505, 1525, 1570, 1723],
  foundry: [1484],
  kiln: [1633, 1647],
  "magma-boulder": [1743],
  "coal-cart": [1781, 1785],
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));
function settle(t: number) {
  return 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
}
/** Frame of a piece that plays once, then holds its first or last frame. */
function cycle(
  { frames, pace, rest }: { frames: number; pace: number; rest: number },
  time: number
) {
  const at = time % (frames * pace + rest);
  return { frame: Math.floor(at / pace), at };
}
const isIn = (x: number, y: number, piece: Piece, inset = 6) => {
  const left = piece.at[0] - piece.foot[0];
  const top = piece.at[1] - piece.foot[1];
  return (
    x > left + inset &&
    x < left + piece.w - inset &&
    y > top + inset &&
    y < top + piece.h
  );
};

interface Oven {
  /** When the fire catches, and when the dragonet comes out. */
  litAt: number;
  poppedAt: number;
  /** When the dragonet leaves for good. */
  leftAt: number;
  /** Last hops of the kiln and of the dragonet. */
  jumpedAt: number;
  lovedAt: number;
}

const COLD: Oven = {
  litAt: -Infinity,
  poppedAt: -Infinity,
  leftAt: -Infinity,
  jumpedAt: -Infinity,
  lovedAt: -Infinity,
};

export interface Work {
  /** Progress the scroll has reached, 0–1. */
  progress: number;
  isRetried: boolean;
  /** The wizard stands in the town. */
  isHere: boolean;
  time: number;
  still: boolean;
  view: View;
  effects: Effects;
}

type Spot =
  | { kind: "crew" | "easel" | "forge" | "crucible" | "lava" }
  | { kind: "kiln" | "dragonet"; index: number };

interface Visit {
  view: View;
  time: number;
  still: boolean;
  /** World row up to which the map is drawn. */
  front: number;
  familiars: Picture;
  effects: Effects;
  pointer: Point | null;
}

/** What the wizard does for the town: a spark for the easel or a kiln. */
export interface Favour {
  to: Point;
  colours: string[];
}

/**
 * Kiln Row at work. The crucible pours eggs, the cart carries them to the
 * kilns, the goblins keep the fires going, and dragonets come out.
 */
export class Foundry {
  private art: Picture | null = null;
  private soil: Picture | null = null;
  private kilns: Picture | null = null;
  private rim: Picture | null = null;
  private readonly hatchlings = new Map<number, Picture>();
  private readonly ovens = KILNS.map(() => ({ ...COLD }));
  private readonly cart = new Cart();
  private readonly crew = new Crew();
  private readonly batch = new Batch();
  private slots: SlotState[] = KILNS.map(() => "Waiting");
  private refire = 0;
  private last = 0;
  private bubbles: { x: number; y: number; at: number }[] = [];
  private bubbledAt = 0;
  private blownAt = -Infinity;
  private tippedAt = -Infinity;
  private paintedAt = 0;
  private favour: Favour | null = null;
  private favouredAt = 0;
  private mine: number | null = null;

  public load() {
    const load = async () => {
      const [art, soil, kilns] = await Promise.all([
        loadImage("foundry"),
        loadImage("foundry-soil"),
        loadImage("kilns"),
      ]);
      this.rim = rimOf(kilns);
      this.soil = soil;
      this.kilns = kilns;
      this.art = art;
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The square stays empty.
    load().catch(() => null);
  }

  public static isMine(kind: string, y: number) {
    return (REPLACED[kind] ?? []).includes(y);
  }

  public static isOutside(view: View) {
    return TOWN.top > view.y + view.height || TOWN.bottom < view.y;
  }

  /** What the slots hold, for the panel and the town alike. */
  public follow(work: Work): SlotState[] {
    const { progress, isRetried, isHere, time, still, view, effects } = work;
    const past = Math.min(100, Math.max(0, time - this.last));
    this.last = time;
    this.refire =
      isRetried && progress >= 0.5
        ? Math.min(1, this.refire + (still ? 1 : past / REFIRE))
        : 0;
    const base = slotStates(progress, isRetried, this.refire);
    let next = base;
    if (isHere && !still) {
      next = this.batch.next(base, time);
    } else {
      this.batch.stop();
    }
    const { phase } = this.batch;
    if (replay.state !== phase) {
      replay.setState(() => phase);
    }
    const isSeen = !still && !Foundry.isOutside(view);
    for (const [index, state] of next.entries()) {
      const before = this.slots[index];
      if (before !== undefined && before !== state) {
        this.turn(index, before, state, isSeen ? time : null, effects);
      }
    }
    this.slots = next;
    if (progress === 0 || !isSeen) {
      this.cart.reset();
    }
    return next;
  }

  private oven(index: number) {
    return this.ovens[index] ?? COLD;
  }

  /** One slot changes; without a clock it only takes the new state. */
  private turn(
    index: number,
    before: SlotState,
    state: SlotState,
    time: number | null,
    effects: Effects
  ) {
    const oven = this.oven(index);
    const [x, y] = KILNS[index] ?? [0, 0];
    if (time === null) {
      oven.litAt = -Infinity;
      oven.poppedAt = -Infinity;
      oven.leftAt = -Infinity;
      return;
    }
    if (before === "Verified") {
      oven.leftAt = time + index * 260;
    }
    if (state === "Running") {
      // A new egg falls in; a failed one only needs fresh coal.
      oven.litAt =
        before === "Waiting" ? this.cart.deliver(index, time) : time + 700;
      if (before === "Failed") {
        this.ask({ to: [x, y - 24], colours: EMBERS }, time);
      }
      oven.jumpedAt = oven.litAt;
    } else if (state === "Verified") {
      oven.poppedAt = time;
      oven.jumpedAt = time;
      effects.ring(x, y - 22, time, "#ffbe3e", 40);
      effects.burst(x, y - 24, time, {
        count: 26,
        colours: ["#ffffff", "#ffe08a", "#ffbe3e"],
        speed: 84,
        lift: 50,
      });
    } else if (state === "Failed") {
      oven.jumpedAt = time;
      effects.shake(time, 160);
      effects.burst(x + 10, y - 66, time, {
        count: 40,
        colours: SOOT,
        speed: 52,
        lift: 50,
        pull: -30,
        life: 1500,
        size: 4,
        spread: [16, 10],
      });
    }
  }

  /** A spark the wizard owes the town now; he lifts his staff for it. */
  public wish(time: number): Favour | null {
    const { favour } = this;
    if (favour === null || time - this.favouredAt > 400) {
      return null;
    }
    this.favour = null;
    return favour;
  }

  private ask(favour: Favour, time: number) {
    this.favour = favour;
    this.favouredAt = time;
  }

  public drawShade(
    context: Context,
    view: View,
    front: number,
    still: boolean
  ) {
    const { art, soil } = this;
    if (art && soil && !Foundry.isOutside(view)) {
      drawGroundwork(context, art, soil, view, still ? Infinity : front);
    }
  }

  /** Everything that stands or moves in the town, with its ground line. */
  public actors(visit: Visit) {
    const { art, kilns, rim } = this;
    const { view, time, still, front, effects } = visit;
    if (!art || !kilns || !rim || Foundry.isOutside(view)) {
      return [];
    }
    this.point(visit.pointer);
    const pour = still ? 6 : this.pourFrame(time);
    if (still) {
      this.cart.hold();
    } else {
      this.cart.step(this.slots, pour > 9, time, effects);
      this.bubble(time);
    }
    const drop = (base: number) => {
      const t = still ? 1 : clamp((front - base) / 90);
      return t === 0 ? null : Math.round((1 - settle(t)) * 110);
    };
    const stand = (
      base: number,
      draw: (context: Context, lift: number) => void
    ) => ({
      base,
      draw: (context: Context) => {
        const lift = drop(base);
        if (lift !== null) {
          draw(context, lift);
        }
      },
    });
    const piece = (item: Piece, frame: number) =>
      stand(item.at[1], (context, lift) => {
        drawPiece(context, art, item, frame, view, lift);
      });
    const isBuilt = still || front > GROUND + 90;
    return [
      piece(CRUCIBLE, pour),
      piece(FORGE, still ? 4 : this.breathe(time, effects)),
      {
        base: FORGE.at[1] + 1,
        draw: (context: Context) => {
          for (const [index, [x, y]] of VENTS.entries()) {
            const frame = Math.floor(((time + index * 1300) % 2700) / 130);
            // On a low screen the title hangs right above the chimneys.
            if (!still && isBuilt && frame < 8 && view.height >= TALL) {
              const left = x - 24 - view.x;
              drawFrame(context, art, SMOKE, frame, 0, left, y - 60 - view.y);
            }
          }
        },
      },
      piece(SPRING, still ? 0 : Math.floor(time / 155) % 6),
      piece(EASEL, still ? 11 : this.paint(time, effects)),
      ...HEAPS.map(([x, y]) =>
        stand(y, (context, lift) => {
          const left = x - 38 - view.x;
          drawFrame(context, art, HEAP, 0, 0, left, y - 33 - view.y - lift);
        })
      ),
      ...KILNS.map(([, base], index) =>
        stand(base, (context, lift) => {
          this.drawKiln(context, { art, kilns, rim }, index, visit, lift);
        })
      ),
      ...SEATS.map(([, base], index) => ({
        base: base + (this.isLeaving(index, time) ? 60 : 0),
        draw: (context: Context) => {
          this.drawDragonet(context, art, index, visit);
        },
      })),
      ...(isBuilt
        ? [
            {
              base: WHEELS,
              draw: (context: Context) => {
                this.cart.draw(context, art, view);
              },
            },
            {
              base: GROUND + 200,
              draw: (context: Context) => {
                this.cart.drawEggs(context, art, view, time);
                this.drawBubbles(context, art, view, time);
              },
            },
            ...this.crew.actors(art, {
              view,
              time,
              still,
              slots: this.slots,
              popped: this.ovens.map(({ poppedAt }) => poppedAt),
              pour,
              effects,
            }),
          ]
        : []),
    ];
  }

  /** The crucible waits between two eggs, unless it was pushed. */
  private pourFrame(time: number) {
    const pushed = time - this.tippedAt;
    if (pushed < POUR.frames * POUR.pace) {
      return Math.floor(pushed / POUR.pace);
    }
    const { frame } = cycle(POUR, time);
    return Math.min(POUR.frames - 1, frame);
  }

  /** The bellows breathe; a push makes them blow twice as fast. */
  private breathe(time: number, effects: Effects) {
    const blown = time - this.blownAt;
    const isBlown = blown < BREATH.frames * 80;
    const frame = isBlown
      ? Math.floor(blown / 80)
      : cycle(BREATH, time).frame % BREATH.frames;
    if (frame === 4 && Math.random() < (isBlown ? 0.8 : 0.12)) {
      effects.burst(FORGE.at[0] - 1, FORGE.at[1] - 24, time, {
        count: isBlown ? 7 : 3,
        colours: EMBERS,
        speed: isBlown ? 120 : 46,
        lift: 40,
        life: 900,
        size: 3,
        spread: [16, 5],
      });
    }
    return frame;
  }

  /** The brush paints the next idea, rests, and starts on a clean sheet. */
  private paint(time: number, effects: Effects) {
    const length = PAINT.frames * PAINT.pace;
    if (time - this.paintedAt > length + PAINT.rest) {
      this.paintedAt = time;
    }
    const at = time - this.paintedAt;
    const frame = Math.min(PAINT.frames - 1, Math.floor(at / PAINT.pace));
    const [x, y] = EASEL.at;
    if (frame > 0 && frame < 11 && Math.random() < 0.05) {
      effects.burst(x + 6, y - 28, time, {
        count: 2,
        colours: ["#a8f0ff", "#f0dcff"],
        speed: 20,
        lift: 16,
        spread: [16, 10],
      });
    }
    // Half-way he lends the brush some magic, and again for the last stroke.
    for (const cue of [PAINT.pace * 3, length]) {
      if (at >= cue && at < cue + 40 && time - this.favouredAt > 500) {
        this.ask({ to: [x, y - 32], colours: CLEAR }, time);
      }
    }
    return frame;
  }

  private bubble(time: number) {
    if (time - this.bubbledAt > 1500) {
      this.bubbledAt = time;
      const { x, y, w, h } = POOL;
      this.bubbles.push({
        x: x + (Math.random() - 0.5) * w,
        y: y + (Math.random() - 0.2) * h,
        at: time,
      });
    }
    this.bubbles = this.bubbles.filter(({ at }) => time - at < PUFF * 6);
  }

  private drawBubbles(
    context: Context,
    art: Picture,
    view: View,
    time: number
  ) {
    for (const { x, y, at } of this.bubbles) {
      const frame = Math.floor((time - at) / PUFF);
      if (frame >= 0 && frame < 6) {
        const left = x - 12 - view.x;
        drawFrame(context, art, BUBBLE, frame, 0, left, y - 22 - view.y);
      }
    }
  }

  /** The kiln under the pointer lights up in the panel too. */
  private point(pointer: Point | null) {
    const spot = pointer && this.spot(...pointer);
    if (isTouchable.state !== (spot !== null)) {
      isTouchable.setState(() => spot !== null);
    }
    const found = spot?.kind === "kiln" ? spot.index : null;
    if (found !== this.mine) {
      // On its way to the panel the pointer may already rest on a slot.
      if (found !== null || pointed.state === this.mine) {
        pointed.setState(() => found);
      }
      this.mine = found;
    }
  }

  private static kilnAt(x: number, y: number) {
    const index = KILNS.findIndex(
      ([kilnX, base]) => Math.abs(x - kilnX) < 32 && y < base && y > base - 74
    );
    return index === -1 ? null : index;
  }

  private kilnFrame(index: number, time: number, still: boolean) {
    const state = this.slots[index];
    const { litAt } = this.oven(index);
    if (state === "Verified") {
      return KILN.hot;
    }
    if (state === "Failed" || (state === "Running" && time < litAt)) {
      const isDead = state === "Failed" || index === 3;
      const smoulder = still ? 1 : Math.floor(time / 180) % 4;
      return isDead ? KILN.failed + smoulder : KILN.cold;
    }
    if (state === "Running") {
      const dance = still ? 2 : Math.floor(time / 110 + index * 1.7) % 6;
      return KILN.work + dance;
    }
    return KILN.cold;
  }

  private drawKiln(
    context: Context,
    { art, kilns, rim }: { art: Picture; kilns: Picture; rim: Picture },
    index: number,
    { view, time, still }: Visit,
    lift: number
  ) {
    const [x, base] = KILNS[index] ?? [0, 0];
    const { w, h } = KILN;
    const { jumpedAt } = this.oven(index);
    const jump = clamp((time - jumpedAt) / HOP);
    const hop = still ? 0 : Math.round(Math.sin(jump * Math.PI) * 9);
    const from = this.kilnFrame(index, time, still) * w;
    const left = x - 33 - Math.round(view.x);
    const top = base - 83 - Math.round(view.y) - lift - hop;
    if (pointed.state === index) {
      for (const [dx, dy] of [
        [-2, 0],
        [2, 0],
        [0, -2],
        [0, 1],
        [-1, -1],
        [1, -1],
      ] as const) {
        context.drawImage(rim, from, 0, w, h, left + dx, top + dy, w, h);
      }
    }
    context.drawImage(kilns, from, 0, w, h, left, top, w, h);
    if (!still && lift === 0) {
      const isLow = view.height < TALL;
      this.drawPuffs(context, art, index, left, top, time, isLow);
    }
  }

  /** White puffs while it works, black clouds when it failed, one gold star. */
  private drawPuffs(
    context: Context,
    art: Picture,
    index: number,
    left: number,
    top: number,
    time: number,
    isLow: boolean
  ) {
    const puff = (row: number, age: number, x: number, y: number) => {
      const step = Math.floor(age / PUFF);
      const frame = isLow && row === 0 ? (LOW[step] ?? 8) : step;
      if (frame >= 0 && frame < 8) {
        const from = left + x - 24;
        drawFrame(context, art, SMOKE, frame, row, from, top + y - 58);
      }
    };
    const state = this.slots[index];
    const clock = time + index * 410;
    const { poppedAt, litAt } = this.oven(index);
    if (state === "Running" && time > litAt) {
      puff(0, clock % 1250, 50, 9);
    } else if (state === "Failed" || (state === "Running" && index === 3)) {
      puff(1, clock % 980, 54, 14);
      puff(1, (clock + 490) % 980, 46, 20);
    } else if (state === "Verified") {
      puff(2, time - poppedAt, 33, 80);
    }
  }

  private hatchling(index: number, familiars: Picture) {
    const hue = HATCHLINGS[index] ?? null;
    if (hue === null) {
      return familiars;
    }
    const known = this.hatchlings.get(index);
    if (known) {
      return known;
    }
    const next = repaint(familiars, tintColours(hue), {
      top: DRAGONET * BIRD,
      height: BIRD,
    });
    this.hatchlings.set(index, next);
    return next;
  }

  private isLeaving(index: number, time: number) {
    const { leftAt } = this.oven(index);
    return this.slots[index] !== "Verified" && time - leftAt < FAREWELL;
  }

  /** Where a dragonet is between its kiln, its seat and the open sky. */
  private flight(index: number, time: number, still: boolean) {
    const seat = SEATS[index] ?? [0, 0];
    const oven = this.oven(index);
    const [kilnX, base] = KILNS[index] ?? [0, 0];
    if (this.slots[index] === "Verified") {
      const t = still ? 1 : (time - oven.poppedAt - 180) / HATCH;
      if (t < 0) {
        return null;
      }
      const s = clamp(t);
      const loved = clamp((time - oven.lovedAt) / (HOP * 2));
      const joy = Math.abs(Math.sin(loved * Math.PI * 2)) * 13;
      return {
        x: kilnX + (seat[0] - kilnX) * s,
        foot: base - 8 + (seat[1] - base + 8) * s,
        lift: Math.sin(s * Math.PI) * 30 + (still ? 0 : joy),
      };
    }
    if (still || !this.isLeaving(index, time)) {
      return null;
    }
    // Two small hops for the run-up, and off it goes.
    const t = Math.max(0, (time - oven.leftAt) / FAREWELL);
    const run = Math.min(1, t / 0.4);
    const rise = Math.max(0, (t - 0.4) / 0.6);
    const side = index < 2 ? 1 : -1;
    return {
      x: seat[0] + side * (run * 10 + rise ** 1.4 * 60),
      foot: seat[1],
      lift: Math.abs(Math.sin(run * Math.PI * 2)) * 8 + rise ** 1.6 * 270,
    };
  }

  private drawDragonet(
    context: Context,
    art: Picture,
    index: number,
    { view, time, still, familiars, effects }: Visit
  ) {
    const at = this.flight(index, time, still);
    if (!at) {
      return;
    }
    const isAway = this.slots[index] !== "Verified";
    const pace = isAway ? 90 : 200;
    const frame = still ? 0 : Math.floor(time / pace + index * 1.7) % 4;
    const left = Math.round(at.x - view.x);
    const foot = Math.round(at.foot - view.y);
    if (at.lift < 60) {
      drawShadow(context, left, foot, at.lift > 6 ? 11 : 16, 2);
    }
    const sheet = this.hatchling(index, familiars);
    context.drawImage(
      sheet,
      frame * BIRD,
      sheet === familiars ? DRAGONET * BIRD : 0,
      BIRD,
      BIRD,
      left - 32,
      foot - 62 - Math.round(at.lift),
      BIRD,
      BIRD
    );
    if (isAway && at.lift > 20 && Math.random() < 0.6) {
      effects.burst(at.x, at.foot - at.lift - 8, time, {
        count: 2,
        colours: ["#ffffff", "#ffe08a", "#ffbe3e"],
        speed: 16,
        pull: 60,
        life: 700,
        spread: [10, 4],
      });
    }
    const { lovedAt } = this.oven(index);
    const loved = Math.floor((time - lovedAt) / PUFF);
    if (loved >= 0 && loved < 8) {
      const top = foot - 98 - Math.round(at.lift);
      drawFrame(context, art, SMOKE, loved, 2, left - 24, top);
    }
  }

  /** What a point of the map belongs to, the nearest thing first. */
  private spot(x: number, y: number): Spot | null {
    if (this.crew.at(x, y)) {
      return { kind: "crew" };
    }
    const seat = SEATS.findIndex(
      ([seatX, seatY], index) =>
        this.slots[index] === "Verified" &&
        Math.abs(x - seatX) < 20 &&
        y < seatY + 3 &&
        y > seatY - 34
    );
    if (seat !== -1) {
      return { kind: "dragonet", index: seat };
    }
    if (isIn(x, y, EASEL)) {
      return { kind: "easel" };
    }
    const kiln = Foundry.kilnAt(x, y);
    if (kiln !== null) {
      return { kind: "kiln", index: kiln };
    }
    if (isIn(x, y, FORGE)) {
      return { kind: "forge" };
    }
    if (isIn(x, y, CRUCIBLE)) {
      return { kind: "crucible" };
    }
    const isOld = Math.abs(x - 598) < 46 && Math.abs(y - 1630) < 32;
    return isOld || isIn(x, y, SPRING) ? { kind: "lava" } : null;
  }

  /** Whatever is under a click answers; false leaves it to the wizard. */
  public poke(
    x: number,
    y: number,
    view: View,
    time: number,
    effects: Effects
  ) {
    const spot = Foundry.isOutside(view) ? null : this.spot(x, y);
    if (!spot) {
      return false;
    }
    switch (spot.kind) {
      case "crew": {
        this.crew.poke(x, y, time, effects);
        break;
      }
      case "dragonet": {
        this.pet(spot.index, time, effects);
        break;
      }
      case "kiln": {
        this.knock(spot.index, time, effects);
        break;
      }
      case "easel": {
        const [easelX, easelY] = EASEL.at;
        this.ask({ to: [easelX, easelY - 32], colours: CLEAR }, time);
        break;
      }
      case "forge": {
        this.blownAt = time;
        break;
      }
      case "crucible": {
        this.tippedAt = time;
        break;
      }
      case "lava": {
        this.spit(x, y, time, effects);
        break;
      }
      default:
    }
    return true;
  }

  /** A kiln jumps and throws sparks; a dead one only coughs. */
  private knock(index: number, time: number, effects: Effects) {
    this.oven(index).jumpedAt = time;
    const isDead = this.slots[index] === "Failed";
    const [x, base] = KILNS[index] ?? [0, 0];
    effects.burst(x + 17, base - 72, time, {
      count: 26,
      colours: isDead ? SOOT : EMBERS,
      speed: 60,
      lift: 80,
      pull: isDead ? -20 : 220,
      life: 1000,
      size: 3,
      spread: [5, 2],
    });
  }

  private pet(index: number, time: number, effects: Effects) {
    this.oven(index).lovedAt = time;
    const [x, y] = SEATS[index] ?? [0, 0];
    effects.burst(x, y - 34, time, {
      count: 14,
      colours: ["#ff7aa8", "#ffc0d6", "#ffffff"],
      speed: 30,
      lift: 40,
      pull: -20,
      life: 1100,
      size: 3,
      spread: [12, 4],
    });
  }

  /** The lava spits where it is pressed; the rocks pass it on to the pool. */
  private spit(x: number, y: number, time: number, effects: Effects) {
    const isWet =
      !isIn(x, y, SPRING) ||
      Math.hypot((x - POOL.x) / POOL.w, (y - POOL.y) / (POOL.h * 1.4)) < 1.2;
    const [spotX, spotY] = isWet ? [x, y + 6] : [POOL.x, POOL.y + 6];
    this.bubbles.push({ x: spotX, y: spotY, at: time });
    effects.burst(spotX, spotY - 6, time, {
      count: 16,
      colours: EMBERS,
      speed: 46,
      lift: 90,
      pull: 260,
      size: 3,
      spread: [6, 2],
    });
  }
}
