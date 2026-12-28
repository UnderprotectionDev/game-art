import type { Recolour } from "./colour";
import type { Effects } from "./effects";
import { loadImage } from "./images";
import type { Picture } from "./images";
import { fitOf } from "./owl-anchors";
import {
  BIRD,
  bodyIndex,
  bodyOf,
  isGone,
  magicOf,
  othersOf,
  rowOf,
  SHEET,
} from "./owl-clips";
import type { Clip } from "./owl-clips";
import { repaint } from "./repaint";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

export const OUTFITS = [
  { id: "hat", name: "Star hat", part: "head" },
  { id: "crown", name: "Crown", part: "head" },
  { id: "goggles", name: "Goggles", part: "head" },
  { id: "scarf", name: "Scarf", part: "neck" },
  { id: "cape", name: "Cape", part: "neck" },
  { id: "lantern", name: "Lantern", part: "neck" },
] as const;
export type OutfitId = (typeof OUTFITS)[number]["id"];

const CELL = 48;
const ACT = { w: 64, h: 80, frames: 8 };
/** Milliseconds each drawing of a dressing act stands. */
const ACT_FRAME = 95;
export const ACT_TIME = ACT_FRAME * ACT.frames;
/** Point of a worn cell, and of an act, that goes on the skull or the neck. */
const GRIP = {
  head: { front: [24, 36], side: [24, 36], act: [32, 38] },
  neck: { front: [24, 14], side: [36, 14], act: [32, 60] },
} as const;
/** Capes hang from the nape, higher than the band round the neck. */
const NAPE: Partial<Record<OutfitId, Point>> = { cape: [0, -8] };
/** Free art pixels a dressed owl needs round its 64 × 64 cell. */
export const ROOM = { top: 16, side: 12 };

/**
 * `outfit-air.webp`: cape and scarf in one layer behind the owl and one in
 * front, drawn for every frame of every body, then the rest in 24 turns.
 */
const CLOTH: Partial<Record<OutfitId, { back: number; front: number }>> = {
  cape: { back: 0, front: 20 },
  scarf: { back: 10, front: 30 },
};
const TURNED = { v: 40 * BIRD, across: 16, turns: 24 };
const TURNED_ORDER: OutfitId[] = ["hat", "crown", "goggles", "lantern"];
/** From the brow, or the neck, to where a piece sits on a level owl. */
const SEAT: Partial<Record<OutfitId, Point>> = {
  hat: [-1, 0],
  crown: [0, 1],
  goggles: [0, 4],
  lantern: [0, 0],
};
/** The eyes of the two with ear tufts are lower under the brow. */
const EYES = [0, 0, 3, 3];

interface Wardrobe {
  worn: Picture;
  acts: Picture;
  air: Picture;
  /** The flashes of the two spells, over any owl. */
  magic: Picture;
}
let wardrobe: Wardrobe | null = null;
let opening: Promise<void> | null = null;

async function open() {
  const [worn, acts, air, magic] = await Promise.all([
    loadImage("outfits"),
    loadImage("outfit-acts"),
    loadImage("outfit-air"),
    loadImage("owl-magic"),
  ]);
  wardrobe = { worn, acts, air, magic };
}

/** Fetches the clothes once; an owl drawn before that is simply undressed. */
export async function openWardrobe() {
  opening ??= open();
  await opening;
}

export interface Dressed {
  /** One of the four, 0–3. */
  owl: number;
  clip: Clip;
  frame: number;
  outfit: OutfitId | null;
  /** Runs the flutter; 0 holds it still. */
  clock?: number;
  /** Milliseconds since the outfit was picked, while it is being put on. */
  age?: number;
}

/** One square cell of a sheet, placed by its corner. */
function stamp(
  context: Context,
  sheet: Picture,
  size: number,
  [u, v]: Point,
  [x, y]: Point
) {
  context.drawImage(sheet, u, v, size, size, x, y, size, size);
}

/**
 * The sheet of one owl: all four at rest and in plain flight, then every other
 * clip of this one. `recolour` gives it its dye.
 */
export function owlSheet(
  owls: Picture,
  owl: number,
  recolour: Recolour | null
): Picture {
  const canvas = document.createElement("canvas");
  canvas.width = SHEET.width;
  canvas.height = SHEET.height;
  const context = canvas.getContext("2d");
  if (!context) {
    return owls;
  }
  context.drawImage(owls, 0, 0);
  context.clearRect(0, SHEET.paired, SHEET.width, SHEET.others);
  const { width, paired, others } = SHEET;
  const from = othersOf(owl);
  context.drawImage(owls, 0, from, width, others, 0, paired, width, others);
  return recolour ? repaint(canvas, recolour) : canvas;
}

/** Hats, goggles and lanterns on a flying owl, turned with it in clean steps. */
function drawTurned(
  context: Context,
  { worn, air }: Wardrobe,
  { owl, clip, frame, outfit, clock = 0 }: Dressed,
  [left, top]: Point
) {
  const index = OUTFITS.findIndex(({ id }) => id === outfit);
  const piece = OUTFITS[index];
  if (piece === undefined) {
    return;
  }
  const fit = fitOf(owl, clip, frame);
  const { turns, v, across } = TURNED;
  const step = Math.round((fit.angle / 360) * turns + turns) % turns;
  const turn = (step / turns) * Math.PI * 2;
  const [x, y] = fit[piece.part];
  const [seatX, seat] = SEAT[piece.id] ?? [0, 0];
  const seatY = seat + (piece.id === "goggles" ? (EYES[owl] ?? 0) : 0);
  const at: Point = [
    left + x + Math.round(seatX * Math.cos(turn) + seatY * Math.sin(turn)),
    top + y + Math.round(seatY * Math.cos(turn) - seatX * Math.sin(turn)),
  ];
  if (step === 0) {
    const [gripX, gripY] = GRIP[piece.part].side;
    const sway = Math.floor(clock / 170) % 4;
    const cell: Point = [sway * CELL, (index * 2 + 1) * CELL];
    stamp(context, worn, CELL, cell, [at[0] - gripX, at[1] - gripY]);
    return;
  }
  const cell = TURNED_ORDER.indexOf(piece.id) * turns + step;
  stamp(
    context,
    air,
    CELL,
    [(cell % across) * CELL, v + Math.floor(cell / across) * CELL],
    [at[0] - CELL / 2, at[1] - CELL / 2]
  );
}

/** An owl on its feet, seen from the front. */
function drawSitting(
  context: Context,
  { worn, acts }: Wardrobe,
  bird: () => void,
  { owl, clip, frame, outfit, clock = 0, age = Infinity }: Dressed,
  [left, top]: Point
) {
  const index = OUTFITS.findIndex(({ id }) => id === outfit);
  const piece = OUTFITS[index];
  if (piece === undefined) {
    bird();
    return;
  }
  const { front, act } = GRIP[piece.part];
  const [x, y] = fitOf(owl, clip, frame)[piece.part];
  if (age < ACT_TIME) {
    bird();
    context.drawImage(
      acts,
      Math.floor(Math.max(0, age) / ACT_FRAME) * ACT.w,
      index * ACT.h,
      ACT.w,
      ACT.h,
      left + x - act[0],
      top + y - act[1],
      ACT.w,
      ACT.h
    );
    return;
  }
  const sway = Math.floor(clock / 170) % 4;
  const layer = (column: number, [hangX, hangY]: Point) => {
    const cell: Point = [column * CELL, index * 2 * CELL];
    const at: Point = [left + x - front[0] + hangX, top + y - front[1] + hangY];
    stamp(context, worn, CELL, cell, at);
  };
  layer(4 + sway, NAPE[piece.id] ?? [0, 0]);
  bird();
  layer(sway, [0, 0]);
}

/**
 * Draws one owl in its outfit from a sheet of `owlSheet`. `left` and `top` are
 * those of the bare cell; clothes reach up to `ROOM` beyond it.
 */
export function drawDressed(
  context: Context,
  sheet: Picture,
  dressed: Dressed,
  left: number,
  top: number
) {
  const { owl, clip, frame, outfit } = dressed;
  const body = bodyOf(clip);
  const at: Point = [left, top];
  const bird = () => {
    const cell: Point = [frame * BIRD, rowOf(body, owl) * BIRD];
    stamp(context, sheet, BIRD, cell, at);
  };
  if (wardrobe === null) {
    bird();
    return;
  }
  if (body === "sit") {
    drawSitting(context, wardrobe, bird, dressed, at);
    return;
  }
  const { air, magic } = wardrobe;
  if (!isGone(clip, frame)) {
    const cloth = outfit === null ? undefined : CLOTH[outfit];
    const layer = (rows: number) => {
      const cell: Point = [frame * BIRD, (rows + bodyIndex(body)) * BIRD];
      stamp(context, air, BIRD, cell, at);
    };
    if (cloth) {
      layer(cloth.back);
      bird();
      layer(cloth.front);
    } else {
      bird();
      drawTurned(context, wardrobe, dressed, at);
    }
  }
  const flash = magicOf(clip, frame);
  if (flash) {
    const cell: Point = [flash.frame * BIRD, flash.row * BIRD];
    const [x, y] = flash.at;
    stamp(context, magic, BIRD, cell, [left + x, top + y]);
  }
}

/** The sheet with one owl at rest in its outfit, for plain sprite drawing. */
export function dressSheet(sheet: Picture, owl: number, outfit: OutfitId) {
  const canvas = document.createElement("canvas");
  canvas.width = BIRD * 4;
  canvas.height = SHEET.paired;
  const context = canvas.getContext("2d");
  if (!context || !wardrobe) {
    return sheet;
  }
  context.drawImage(sheet, 0, 0);
  const top = rowOf("sit", owl) * BIRD;
  context.clearRect(0, top, canvas.width, BIRD);
  for (let frame = 0; frame < 4; frame += 1) {
    const left = frame * BIRD;
    const dressed = { owl, outfit, frame, clock: frame * 170 };
    context.save();
    context.beginPath();
    context.rect(left, top, BIRD, BIRD);
    context.clip();
    drawDressed(context, sheet, { ...dressed, clip: "rest" }, left, top);
    context.restore();
  }
  return canvas;
}

export const hasWardrobe = () => wardrobe !== null;

const PETALS = ["#ff9fc0", "#fff1d6", "#ff8a70", "#ffd65a"];
const STARS = ["#ffd65a", "#fff6c8", "#ffffff"];

/** What an outfit leaves behind: petals, stars, wind, wool, sparks. */
const TRAILS: Record<
  OutfitId,
  { every: number; burst: Parameters<Effects["burst"]>[3] }
> = {
  hat: {
    every: 260,
    burst: {
      count: 1,
      colours: STARS,
      speed: 8,
      pull: 26,
      life: 1300,
      size: 2,
    },
  },
  crown: {
    every: 300,
    burst: {
      count: 1,
      colours: PETALS,
      speed: 14,
      pull: 22,
      life: 2000,
      size: 3,
    },
  },
  goggles: {
    every: 170,
    burst: {
      count: 1,
      colours: ["#aef2ff", "#ffffff"],
      speed: 6,
      pull: 0,
      life: 420,
      size: 2,
    },
  },
  scarf: {
    every: 380,
    burst: {
      count: 1,
      colours: ["#ffffff", "#ffd9d0"],
      speed: 10,
      pull: 34,
      life: 1100,
      size: 2,
    },
  },
  cape: {
    every: 220,
    burst: {
      count: 1,
      colours: ["#ffd65a", "#ff8a70", "#fff6c8"],
      speed: 12,
      pull: 18,
      life: 900,
      size: 2,
    },
  },
  lantern: {
    every: 330,
    burst: {
      count: 1,
      colours: ["#ffbe3e", "#ff8a3c", "#fff0a0"],
      speed: 8,
      pull: -26,
      life: 1200,
      size: 2,
    },
  },
};
const trailed = { slot: 0 };

/** Leaves the trail of an outfit at the owl, on its own beat. */
export function trail(
  effects: Effects,
  outfit: OutfitId | null,
  [x, y]: Point,
  time: number
) {
  if (outfit === null) {
    return;
  }
  const { every, burst } = TRAILS[outfit];
  const slot = Math.floor(time / every);
  if (slot !== trailed.slot) {
    trailed.slot = slot;
    effects.burst(x, y, time, { ...burst, spread: [12, 6] });
  }
}

/** Steps of warm light a lantern throws, from the rim to the flame. */
export const GLOW = [
  [46, 0.07],
  [32, 0.1],
  [18, 0.14],
] as const;
