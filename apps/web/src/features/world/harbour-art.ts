import { owlColours } from "./colour";
import type { Format, Plumage } from "./engine-state";
import { loadImage } from "./images";
import type { Picture } from "./images";
import { drawDressed, hasWardrobe, ROOM } from "./outfits";
import { FRAMES, lengthOf, SHEET } from "./owl-clips";
import { repaint } from "./repaint";

export type Context = CanvasRenderingContext2D;
/** A cut of a sheet. */
export interface Box {
  u: number;
  v: number;
  w: number;
  h: number;
}
export interface HarbourArt {
  /** The gate, the ship, the dock with its workers, and the far ships. */
  port: Picture;
  /** What waits behind the gate. */
  game: Picture;
  dusk: Picture;
  owls: Picture;
  digits: Picture;
}

export async function loadHarbour(): Promise<HarbourArt> {
  const [port, game, dusk, owls, digits] = await Promise.all([
    loadImage("harbour"),
    loadImage("harbour-game"),
    loadImage("dusk"),
    loadImage("owls"),
    loadImage("digits"),
  ]);
  return { port, game, dusk, owls, digits };
}

export const clamp = (value: number) => Math.min(1, Math.max(0, value));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** Goes a little too far and comes back. */
export const settle = (t: number) =>
  1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
export const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share;
export const wrap = (value: number, size: number) =>
  ((value % size) + size) % size;
/** Frame of a loop. */
export const loop = (time: number, pace: number, count: number) =>
  wrap(Math.floor(time / pace), count);

export function put(
  context: Context,
  image: Picture,
  { u, v, w, h }: Box,
  x: number,
  y: number,
  frame = 0
) {
  context.drawImage(
    image,
    u + frame * w,
    v,
    w,
    h,
    Math.round(x),
    Math.round(y),
    w,
    h
  );
}

/** The same, looking to the left; `x` stays the left edge. */
export function putFlipped(
  context: Context,
  image: Picture,
  cut: Box,
  x: number,
  y: number,
  frame = 0
) {
  context.save();
  context.translate(Math.round(x) * 2 + cut.w, 0);
  context.scale(-1, 1);
  put(context, image, cut, x, y, frame);
  context.restore();
}

/** Repeats a strip across the screen. */
export function tile(
  context: Context,
  image: Picture,
  strip: Box,
  width: number,
  y: number,
  shift: number
) {
  for (let x = -wrap(Math.round(shift), strip.w); x < width; x += strip.w) {
    put(context, image, strip, x, y);
  }
}

const CRATE: Box = { u: 808, v: 396, w: 28, h: 28 };
const LIDS = 7;
const CRATE_ROW: Record<Format, number> = {
  PNG: 0,
  Sheet: 1,
  "Godot 4": 2,
  Aseprite: 3,
};
/** One crate by the middle of its foot; `lid` goes from 0 shut to 1 open. */
export function drawCrate(
  context: Context,
  { port }: HarbourArt,
  format: Format,
  x: number,
  y: number,
  lid = 0
) {
  const cut = { ...CRATE, v: CRATE.v + CRATE_ROW[format] * CRATE.h };
  const frame = Math.min(LIDS - 1, Math.floor(clamp(lid) * LIDS));
  put(context, port, cut, x - 14, y - 27, frame);
}

/** Bursts, 12 drawings each. */
const FX = { dust: 0, star: 1, splash: 2, confetti: 3 } as const;
export type Burst = keyof typeof FX;
/** Dust and water grow from the ground, light from its middle. */
const FX_FOOT: Record<Burst, number> = {
  dust: 56,
  star: 32,
  splash: 60,
  confetti: 48,
};
export function drawBurst(
  context: Context,
  { game }: HarbourArt,
  kind: Burst,
  x: number,
  y: number,
  share: number
) {
  if (share < 0 || share >= 1) {
    return;
  }
  const cut = { u: 0, v: 512 + FX[kind] * 64, w: 64, h: 64 };
  put(context, game, cut, x - 32, y - FX_FOOT[kind], Math.floor(share * 12));
}

/** Cells of a dressed owl: at rest and in flight. */
export const OWL_ROW = { rest: 0, fly: 1 } as const;
export const OWL = { w: 64 + ROOM.side * 2, h: 64 + ROOM.top };

const sheets = new Map<string, HTMLCanvasElement>();

/** One owl in one set of colours and clothes, ready to draw. */
export function owlSheet(
  owls: Picture,
  { owl, feather, outfit }: Plumage
): Picture {
  const isWorn = outfit !== null && hasWardrobe();
  const key = `${owl}/${feather}/${isWorn ? outfit : null}`;
  const known = sheets.get(key);
  if (known) {
    return known;
  }
  const painted =
    feather === null
      ? owls
      : repaint(owls, owlColours(owl, feather), {
          top: 0,
          height: SHEET.paired,
        });
  const sheet = document.createElement("canvas");
  sheet.width = OWL.w * FRAMES;
  sheet.height = OWL.h * 2;
  const context = sheet.getContext("2d");
  if (!context) {
    return sheet;
  }
  for (let cell = 0; cell < FRAMES * 2; cell += 1) {
    const row = Math.floor(cell / FRAMES);
    const clip = row === OWL_ROW.rest ? "rest" : "fly";
    const frame = (cell % FRAMES) % lengthOf(clip);
    const look = {
      owl,
      clip,
      frame,
      outfit: isWorn ? outfit : null,
      clock: frame * 90,
    } as const;
    const left = (cell % FRAMES) * OWL.w + ROOM.side;
    drawDressed(context, painted, look, left, row * OWL.h + ROOM.top);
  }
  sheets.set(key, sheet);
  return sheet;
}

/** An owl by the middle of its 64 × 64 cell. */
export function drawOwl(
  context: Context,
  sheet: Picture,
  row: number,
  frame: number,
  x: number,
  y: number,
  isLeft = false
) {
  const left = Math.round(x) - OWL.w / 2;
  const top = Math.round(y) - 32 - ROOM.top;
  const cell = { u: 0, v: row * OWL.h, ...OWL };
  const draw = isLeft ? putFlipped : put;
  draw(context, sheet, cell, left, top, frame);
}

/** The pennant an owl carries that is out of date, by the foot of its pole. */
export function drawPennant(
  context: Context,
  { game }: HarbourArt,
  x: number,
  y: number,
  time: number
) {
  const cut = { u: 924, v: 244, w: 29, h: 30 };
  put(context, game, cut, x - 4, y - 30 + (loop(time, 420, 2) === 0 ? 0 : 1));
}

const DIGIT = { w: 10, h: 12, step: 8 };
export const widthOf = (text: string) => text.length * DIGIT.step + 2;
/** Golden numbers. */
export function write(
  context: Context,
  { digits }: HarbourArt,
  text: string,
  x: number,
  y: number
) {
  for (const [index, sign] of text.split("").entries()) {
    const cell = { u: 0, v: DIGIT.h, w: DIGIT.w, h: DIGIT.h };
    put(context, digits, cell, x + index * DIGIT.step, y, Number(sign));
  }
}

const TREE: Box = { u: 0, v: 64, w: 64, h: 64 };
/** What goes into the two crates of a delivery, by the middle of its foot. */
export function drawGoods(
  context: Context,
  art: HarbourArt,
  format: Format,
  owl: Picture,
  index: number,
  x: number,
  y: number
) {
  if (index === 0) {
    drawOwl(context, owl, OWL_ROW.rest, 0, x, y - 30);
    return;
  }
  const { game } = art;
  if (format === "Godot 4") {
    put(context, game, TREE, x - 24, y - 64);
  } else if (format === "PNG") {
    put(context, game, { u: 956, v: 244, w: 52, h: 49 }, x - 26, y - 49);
  } else if (format === "Sheet") {
    put(context, game, { u: 512, v: 240, w: 50, h: 50 }, x - 25, y - 50);
  } else {
    put(context, game, { u: 832, v: 244, w: 54, h: 60 }, x - 27, y - 60);
  }
}
