import type { Picture } from "./images";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

/** Cells of one figure in `voyage/festival.webp`, side by side. */
export interface Strip {
  u: number;
  v: number;
  w: number;
  h: number;
  /** Cells before the strip goes on in the next row. */
  across?: number;
  /** Order in which the drawings are shown. */
  frames: readonly number[];
  /** Milliseconds one drawing stands. */
  pace: number;
}

const isle = (u: number, v: number): Strip => ({
  u,
  v,
  w: 130,
  h: 110,
  frames: [0, 1, 2, 3, 2, 1],
  pace: 130,
});
const balloon = (u: number, v: number) => {
  const cell = { u, v, w: 70, h: 100, pace: 130 };
  return {
    idle: { ...cell, frames: [0, 0, 0, 0, 0, 0, 1, 2, 2, 1, 2, 2, 1] },
    caught: { ...cell, u: u + 210, frames: [0, 1, 2, 3, 3, 2, 3, 3, 2, 3, 3] },
  } satisfies Record<string, Strip>;
};
const racer = (u: number): Strip => ({
  u,
  v: 1344,
  w: 64,
  h: 48,
  frames: [0, 0, 1, 2, 2, 3, 3, 1],
  pace: 70,
});
const kite = (u: number): Strip => ({
  u,
  v: 1392,
  w: 52,
  h: 52,
  frames: [0, 1, 2, 3, 4, 5],
  pace: 110,
});
const ring = (u: number, v: number, frames: number[], pace: number): Strip => ({
  u,
  v,
  w: 60,
  h: 72,
  frames,
  pace,
});

export const DRAGON: Strip = {
  u: 0,
  v: 0,
  w: 300,
  h: 110,
  across: 3,
  frames: [0, 1, 2, 3, 4, 5, 6, 3, 7, 8],
  pace: 120,
};
export const WHALE: Strip = {
  u: 0,
  v: 330,
  w: 220,
  h: 110,
  across: 4,
  frames: [0, 1, 2, 3, 4, 5, 6, 7],
  pace: 190,
};
export const CASTLE: Strip = {
  u: 0,
  v: 550,
  w: 200,
  h: 120,
  frames: [0, 1, 2, 3],
  pace: 190,
};
/** One island per land, in the order of the lands. */
export const ISLES = [
  // The sails only ever turn one way.
  { ...isle(0, 670), frames: [0, 1, 2, 3], pace: 120 },
  { ...isle(520, 670), pace: 420 },
  isle(0, 780),
  { ...isle(520, 780), pace: 170 },
] as const;
/** The mill island with its waterfall from running to solid ice. */
export const FROZEN: Strip = { ...isle(0, 890), frames: [0, 1, 2, 3] };
export const BALLOONS = [
  balloon(0, 1000),
  balloon(490, 1000),
  balloon(0, 1100),
] as const;
export const RACERS = [racer(0), racer(256), racer(512)] as const;
export const CARPS = [kite(0), kite(312)] as const;
export const LANTERN = kite(624);
export const HOOP = ring(0, 1200, [0, 0, 1, 2, 3, 4, 5, 5], 110);
export const HOOP_LIT = ring(360, 1200, [0, 1, 2, 3, 4, 5], 85);
export const PORTAL = ring(0, 1272, [0, 1, 2, 3, 4, 5, 4, 3], 100);
export const PORTAL_OPEN = ring(360, 1272, [0, 1, 2, 3, 4, 5], 60);
export const LETTER: Strip = {
  u: 722,
  v: 1200,
  w: 16,
  h: 9,
  frames: [0],
  pace: 100,
};
export const STAR: Strip = {
  u: 740,
  v: 1200,
  w: 18,
  h: 17,
  frames: [0],
  pace: 100,
};

/** Number of the drawing that shows after a while of playing. */
export const tick = ({ frames, pace }: Strip, played: number) =>
  Math.floor(Math.max(0, played) / pace) % frames.length;

/** Draws one cell round its middle, or only one half of it. */
export function stamp(
  context: Context,
  sheet: Picture,
  strip: Strip,
  step: number,
  [x, y]: Point,
  half: "both" | "left" | "right" = "both"
) {
  const { u, v, w, h, across = Infinity, frames } = strip;
  const cell = frames[step % frames.length] ?? 0;
  const column = across === Infinity ? cell : cell % across;
  const row = across === Infinity ? 0 : Math.floor(cell / across);
  const skip = half === "right" ? w / 2 : 0;
  const wide = half === "both" ? w : w / 2;
  context.drawImage(
    sheet,
    u + column * w + skip,
    v + row * h,
    wide,
    h,
    Math.round(x) - w / 2 + skip,
    Math.round(y) - h / 2,
    wide,
    h
  );
}

/** The same, tumbled by quarter turns so every pixel stays on the grid. */
export function tumble(
  context: Context,
  sheet: Picture,
  strip: Strip,
  step: number,
  [x, y]: Point,
  quarters: number
) {
  context.save();
  context.translate(Math.round(x), Math.round(y));
  context.rotate((quarters * Math.PI) / 2);
  stamp(context, sheet, strip, step, [0, 0]);
  context.restore();
}

/** Whether a point lies on the figure, with a little room round it. */
export const isOn = (
  { w, h }: Strip,
  [x, y]: Point,
  [atX, atY]: Point,
  share = 0.42
) => Math.abs(atX - x) < w * share && Math.abs(atY - y) < h * share;
