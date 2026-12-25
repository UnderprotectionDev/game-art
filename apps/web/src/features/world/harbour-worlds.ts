import type { Format } from "./engine-state";
import {
  clamp,
  drawBurst,
  drawOwl,
  drawPennant,
  easeOut,
  loop,
  mix,
  OWL,
  OWL_ROW,
  put,
  settle,
  smooth,
  wrap,
} from "./harbour-art";
import type { Box, Context, HarbourArt } from "./harbour-art";
import { drawBee, drawEarth, drawSlime } from "./harbour-game-view";
import type { Pane } from "./harbour-game-view";
import type { Picture } from "./images";
import { FRAMES, PACE } from "./owl-clips";

/** What one of the three quiet formats shows, and since when. */
export interface Show {
  owl: Picture;
  isOld: boolean;
  /** Seconds since the crates opened. */
  age: number;
  /** Seconds since the visitor touched it last. */
  poked: number;
  /** Place of that touch, 0 to 1 across the pane. */
  pokedAt: number;
  /** Where the crates opened, in the pane. */
  from: readonly (readonly [number, number])[];
}

const WALL: Box = { u: 832, v: 32, w: 191, h: 106 };
const CELL: Box = { u: 910, v: 140, w: 49, h: 58 };
const REEL: Box = { u: 512, v: 240, w: 50, h: 50 };
const EASEL: Box = { u: 832, v: 140, w: 74, h: 100 };
/** The canvas on the easel, from its corner. */
const SHEET = { x: 7, y: 17, w: 62, h: 54 };
const BRUSH: Box = { u: 832, v: 244, w: 54, h: 60 };
const PALETTE: Box = { u: 890, v: 244, w: 32, h: 28 };

const canvasOf = (w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
};
const cached = <Key extends object, Value>(make: (key: Key) => Value) => {
  const known = new WeakMap<Key, Value>();
  return (key: Key) => {
    let value = known.get(key);
    if (value === undefined) {
      value = make(key);
      known.set(key, value);
    }
    return value;
  };
};

/* One picture per file: they fly in and hang themselves on the wall. */

interface Frame {
  cut: Box;
  /** The hole in the frame. */
  x: number;
  y: number;
  w: number;
  h: number;
}
const WIDE_FRAME: Frame = {
  cut: { u: 712, v: 240, w: 55, h: 71 },
  x: 7,
  y: 24,
  w: 41,
  h: 40,
};
const SMALL_FRAME: Frame = {
  cut: { u: 768, v: 240, w: 46, h: 59 },
  x: 6,
  y: 19,
  w: 34,
  h: 34,
};
const TITLES = ["owl", "astronomer", "cauldron"] as const;

/** The frame with its picture, on the squares that stand for nothing. */
function framed(
  art: HarbourArt,
  owl: Picture,
  { cut, x, y, w, h }: Frame,
  title: (typeof TITLES)[number]
) {
  const canvas = canvasOf(cut.w, cut.h);
  const context = canvas.getContext("2d");
  if (!context) {
    return canvas;
  }
  context.save();
  context.beginPath();
  context.rect(x, y, w, h);
  context.clip();
  for (let place = 0; place < 100; place += 1) {
    const column = place % 10;
    const row = Math.floor(place / 10);
    context.fillStyle = (column + row) % 2 === 0 ? "#fff6e0" : "#e3dcf4";
    context.fillRect(x + column * 6, y + row * 6, 6, 6);
  }
  const middle = x + Math.floor(w / 2);
  if (title === "owl") {
    drawOwl(
      context,
      owl,
      OWL_ROW.rest,
      0,
      middle,
      y + h - 29 + (h < 40 ? 3 : 0)
    );
  } else if (title === "astronomer") {
    put(context, art.game, { u: 712, v: 312, w: 48, h: 62 }, middle - 24, y);
  } else {
    const pot = { u: 956, v: 244, w: 52, h: 49 };
    put(context, art.game, pot, middle - 26, y + h - 46);
  }
  context.restore();
  put(context, art.game, cut, 0, 0);
  return canvas;
}

const galleries = new WeakMap<Picture, Map<boolean, HTMLCanvasElement[]>>();
function galleryOf(art: HarbourArt, owl: Picture, isSmall: boolean) {
  let sizes = galleries.get(owl);
  if (!sizes) {
    sizes = new Map();
    galleries.set(owl, sizes);
  }
  let pictures = sizes.get(isSmall);
  if (!pictures) {
    const frame = isSmall ? SMALL_FRAME : WIDE_FRAME;
    pictures = TITLES.map((title) => framed(art, owl, frame, title));
    sizes.set(isSmall, pictures);
  }
  return pictures;
}

/** Hangs from its nail and swings: every few rows move a little further. */
const BAND = 4;
function drawSwinging(
  context: Context,
  picture: HTMLCanvasElement,
  x: number,
  y: number,
  swing: number
) {
  const { width, height } = picture;
  for (let row = 0; row < height; row += BAND) {
    const tall = Math.min(BAND, height - row);
    const shift = Math.round((row / height) * swing);
    context.drawImage(
      picture,
      0,
      row,
      width,
      tall,
      Math.round(x) + shift,
      Math.round(y) + row,
      width,
      tall
    );
  }
}

const HANG = 0.55;
const swingOf = (since: number, force: number) =>
  since < 0 ? 0 : Math.sin(since * 7.4) * force * Math.exp(-since * 1.25);

function drawGallery(
  context: Context,
  art: HarbourArt,
  pane: Pane,
  { owl, isOld, age, poked, pokedAt, from }: Show
) {
  const { w, h, ground } = pane;
  const isSmall = w < 180;
  const foot = h - ground;
  const time = age * 1000;
  const top = foot - (isSmall ? 82 : 103);
  const rise = Math.round((1 - settle(clamp(age / 0.45))) * 120);
  context.save();
  context.beginPath();
  context.rect(0, 0, w, foot + 4);
  context.clip();
  put(context, art.game, WALL, (w - WALL.w) / 2, top + rise);
  context.restore();
  const pictures = galleryOf(art, owl, isSmall);
  const wide = pictures[0]?.width ?? 0;
  const gap = isSmall ? 47 : 60;
  for (const [index, picture] of pictures.entries()) {
    const x = w / 2 + (index - 1) * gap - wide / 2;
    const y = top + 15;
    const share = (age - 0.5 - index * 0.5) / HANG;
    if (share <= 0) {
      continue;
    }
    if (share < 1) {
      const [fromX, fromY] = from[index % from.length] ?? [w / 2, 0];
      const lift = Math.sin(share * Math.PI) * 14;
      const left = mix(fromX - wide / 2, x, smooth(share));
      const place = mix(fromY - 20, y, smooth(share)) - lift;
      drawSwinging(context, picture, left, place, (1 - share) * 14);
      continue;
    }
    const since = age - 0.5 - index * 0.5 - HANG;
    const reach = Math.abs(pokedAt - (index + 0.5) / 3);
    const breeze = Math.sin(age * 0.9 + index * 1.4) * 1.2;
    const swing =
      swingOf(since, 11) + swingOf(poked - reach * 0.4, 17 - reach * 12);
    drawSwinging(context, picture, x, y, swing + breeze);
    const nail = x + wide / 2;
    drawBurst(context, art, "star", nail, y + 3, since / 0.5);
    // A gleam runs over one frame after the other.
    const gleam = wrap(age - index * 0.35, 5) / 0.5;
    const corner = x + wide - 7;
    if (since > 1) {
      drawBurst(context, art, "star", corner, y + (isSmall ? 18 : 23), gleam);
    }
    if (index === 0 && isOld) {
      drawPennant(context, art, x + wide - 12, y + 22, time);
    }
  }
  drawEarth(context, art, pane, 0);
  if (age > 2.4) {
    // The only visitor hops along the wall, and stops at every picture.
    const way = wrap(age - 2.4, 16);
    const leg = Math.min(4, Math.floor(way / 3.2));
    const step = clamp(wrap(way, 3.2) / 1.6);
    const stops = [-20, w / 2 - gap, w / 2, w / 2 + gap, w + 20, w + 20];
    const x = mix(stops[leg] ?? 0, stops[leg + 1] ?? 0, step);
    const frame = step < 1 ? loop(time, 110, 6) : loop(time, 300, 2);
    drawSlime(context, art, frame, x, foot + 3);
  }
  const flight = wrap(age * 26, w + 200) - 60;
  drawBee(context, art, time, flight, 24 + Math.sin(age * 2.2) * 8);
}

/* A sheet: the strip unrolls, its frames light up, and the owl takes off. */

const UNROLL = 1.25;
const STEP = PACE.fly / 1000;
/** How long one frame is lit before the owl flies. */
const SLOW = 0.22;
const TAKEOFF = UNROLL + SLOW * FRAMES;

/** The frames in the dark, and the same ones lit. */
const stripOf = (art: HarbourArt) =>
  cached((owl: Picture) => {
    const canvas = canvasOf(CELL.w * FRAMES, CELL.h * 2);
    const context = canvas.getContext("2d");
    if (!context) {
      return canvas;
    }
    for (let cell = 0; cell < FRAMES * 2; cell += 1) {
      const frame = cell % FRAMES;
      const isLit = cell >= FRAMES;
      const x = frame * CELL.w;
      const y = isLit ? CELL.h : 0;
      const cut = isLit ? { ...CELL, u: CELL.u + 50 } : CELL;
      put(context, art.game, cut, x, y);
      context.save();
      context.beginPath();
      context.rect(x + 2, y + 8, CELL.w - 2, CELL.h - 16);
      context.clip();
      drawOwl(context, owl, OWL_ROW.fly, frame, x + 25, y + 31);
      context.restore();
    }
    return canvas;
  });
let strips: ((owl: Picture) => HTMLCanvasElement) | null = null;

function drawStrip(
  context: Context,
  art: HarbourArt,
  pane: Pane,
  { owl, isOld, age, poked, from }: Show
) {
  const { w, h, ground } = pane;
  drawEarth(context, art, pane, 0);
  strips ??= stripOf(art);
  const strip = strips(owl);
  const top = h - ground - CELL.h + 6;
  const roll = clamp((age - 0.25) / (UNROLL - 0.25));
  // First the strip runs on so that the lit frame stays in view, then it idles.
  const hold = w < 180 ? 0.9 : 1.4;
  const fed = clamp((age - UNROLL) / (TAKEOFF - UNROLL)) * FRAMES - 1 - hold;
  const travel = Math.max(0, fed * CELL.w) + Math.max(0, age - TAKEOFF) * 17;
  // The reel rolls to the right edge and goes on feeding the strip.
  const end = w - 22;
  const edge = mix(-20, end, easeOut(roll));
  const isSlow = age < TAKEOFF;
  const frame = isSlow
    ? Math.min(FRAMES - 1, Math.floor(Math.max(0, age - UNROLL) / SLOW))
    : loop(age - TAKEOFF, STEP, FRAMES);
  const first = Math.floor(travel / CELL.w);
  for (let place = first; place * CELL.w - travel < edge; place += 1) {
    const x = Math.round(place * CELL.w - travel);
    const wide = Math.min(CELL.w, Math.ceil(edge - x));
    const cell = wrap(place, FRAMES);
    const isLit = age > UNROLL && cell === frame;
    if (wide > 0) {
      const cut = {
        u: cell * CELL.w,
        v: isLit ? CELL.h : 0,
        w: wide,
        h: CELL.h,
      };
      put(context, strip, cut, x, top);
    }
  }
  const reelY = top + CELL.h - REEL.h - 4;
  const drop = clamp(age / 0.25);
  const [fromX, fromY] = from[1] ?? [w / 2, 0];
  const reelX = roll > 0 ? edge : mix(fromX, -20, drop);
  const height = roll > 0 ? reelY : mix(fromY, reelY, drop * drop);
  const turn = Math.floor((edge + travel) / 6);
  put(context, art.game, REEL, reelX - 25, height, wrap(turn, 4));
  if (age < TAKEOFF - SLOW) {
    return;
  }
  // Out of the last lit frame and up into the sky.
  const flight = age - TAKEOFF + SLOW;
  const leap = clamp(flight / 0.8);
  const start = (hold + 0.5) * CELL.w;
  const homeX = w / 2 + Math.sin(flight * 0.7) * w * 0.24;
  const homeY = Math.max(33, top / 2 + 6) + Math.sin(flight * 1.9) * 5;
  const loopy = clamp(poked / 0.9);
  const spin = poked < 0.9 ? Math.sin(loopy * Math.PI) : 0;
  const x = mix(start, homeX, smooth(leap));
  const y = mix(top + 30, homeY, settle(leap)) + spin * 26;
  drawBurst(context, art, "star", start, top + 30, flight / 0.5);
  drawBurst(context, art, "star", x, y, poked / 0.6);
  const isLeft = leap === 1 && Math.cos(flight * 0.7) < 0;
  if (isOld) {
    drawPennant(context, art, x + (isLeft ? 5 : -5), y - 4, age * 1000);
  }
  drawOwl(context, owl, OWL_ROW.fly, frame, x, y, isLeft);
}

/* A source file: layers that fly in, spread, and slide into one picture. */

interface Layers {
  /** Line, colour, light: together they are the owl. */
  parts: HTMLCanvasElement[];
}
const lightOf = ([r = 0, g = 0, b = 0]: ArrayLike<number> & Iterable<number>) =>
  r * 0.3 + g * 0.59 + b * 0.11;
/** Where the brightest quarter of a picture begins. */
function brightestOf({ data }: ImageData) {
  const values: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]) {
      values.push(lightOf(data.subarray(i, i + 3)));
    }
  }
  values.sort((one, other) => one - other);
  return values[Math.floor(values.length * 0.72)] ?? 200;
}
/** Takes the owl apart by light; nothing is added and nothing is lost. */
const layersOf = cached((owl: Picture): Layers => {
  const parts = [0, 1, 2].map(() => canvasOf(OWL.w, OWL.h));
  const source = canvasOf(OWL.w, OWL.h).getContext("2d", {
    willReadFrequently: true,
  });
  if (!source) {
    return { parts };
  }
  source.drawImage(owl, 0, 0, OWL.w, OWL.h, 0, 0, OWL.w, OWL.h);
  const all = source.getImageData(0, 0, OWL.w, OWL.h);
  const layers = parts.map(() => new ImageData(OWL.w, OWL.h));
  const bright = brightestOf(all);
  for (let i = 0; i < all.data.length; i += 4) {
    const [r = 0, g = 0, b = 0, a = 0] = all.data.subarray(i, i + 4);
    const value = lightOf([r, g, b]);
    if (a > 0 && value < 52) {
      layers[0]?.data.set([r, g, b, 255], i);
    } else if (a > 0) {
      const tone = value > bright ? 0.56 : 1;
      layers[1]?.data.set([r * tone, g * tone, b * tone, 255], i);
    }
    if (a > 0 && value > bright) {
      layers[2]?.data.set([r, g, b, 255], i);
    }
  }
  for (const [index, layer] of layers.entries()) {
    parts[index]?.getContext("2d")?.putImageData(layer, 0, 0);
  }
  return { parts };
});

const PLATES = 4;
/** Tints of the plates: paper, line, colour, light. */
const TINTS = ["#fff3d6", "#cfd6ff", "#ffd9b0", "#fff7a8"];
const EDGES = ["#c98a35", "#5a62c8", "#d8703a", "#e0a52a"];

function drawPlate(
  context: Context,
  parts: HTMLCanvasElement[],
  index: number,
  x: number,
  y: number,
  body: number
) {
  const left = Math.round(x);
  const top = Math.round(y);
  const { w, h } = SHEET;
  if (body > 0) {
    context.fillStyle = "#1a1038";
    context.fillRect(left - 2, top - 2, w + 4, h + 4);
    context.fillStyle = EDGES[index] ?? "";
    context.fillRect(left - 1, top - 1, w + 2, h + 2);
    context.fillStyle = TINTS[index] ?? "";
    context.fillRect(left + 1, top + 1, w - 2, h - 2);
    // Empty squares, as on every layer.
    context.fillStyle = "rgba(255, 255, 255, 0.42)";
    const squares = index > 0 ? 80 : 0;
    for (let place = 0; place < squares; place += 1) {
      const column = place % 10;
      const row = Math.floor(place / 10);
      if ((column + row) % 2 === 0) {
        const wide = Math.min(6, w - 2 - column * 6);
        const tall = Math.min(6, h - 2 - row * 6);
        if (wide > 0 && tall > 0) {
          const [cellX, cellY] = [left + 1 + column * 6, top + 1 + row * 6];
          context.fillRect(cellX, cellY, wide, tall);
        }
      }
    }
  }
  const part = parts.at(index - 1);
  if (index > 0 && part) {
    context.drawImage(part, left + w / 2 - OWL.w / 2, top + h - OWL.h + 2);
  }
}

/** Seconds of one round: spread, join, paint, fly, rest. */
const SPREAD = 2.4;
const JOIN = SPREAD + 0.5;
const PAINT = JOIN + 1.5;
const ROUND = 13.5;
const FLY = 3.2;

/** The sheet on the easel, and how far its round has come. */
interface Easel {
  left: number;
  top: number;
  round: number;
  /** How much of the light is painted, 0 to 1. */
  paint: number;
}
interface Spread extends Pick<Show, "age" | "from"> {
  /** 1 while the layers lie apart, 0 once they are one picture. */
  spread: number;
  isSmall: boolean;
  w: number;
}
function drawSpread(
  context: Context,
  parts: HTMLCanvasElement[],
  { left, top }: Easel,
  { age, from, spread, isSmall, w }: Spread
) {
  const stepX = isSmall ? 20 : 31;
  for (let index = 0; index < PLATES; index += 1) {
    const share = age < 3 ? clamp((age - 0.35 - index * 0.28) / 0.42) : 1;
    if (share > 0) {
      const [fromX, fromY] = from[index % from.length] ?? [w, 0];
      const homeX = left + (index - 1.5) * stepX * spread;
      const homeY = top + (1.5 - index) * 7 * spread;
      const plateX = mix(fromX - SHEET.w / 2, homeX, settle(share));
      const plateY = mix(fromY - SHEET.h / 2, homeY, settle(share));
      drawPlate(context, parts, index, plateX, plateY, 1);
    }
  }
}
/** The layers lie on each other; the last one, the light, is painted. */
function drawPainting(
  context: Context,
  parts: HTMLCanvasElement[],
  { left, top, paint }: Easel
) {
  drawPlate(context, parts, 0, left, top, 1);
  drawPlate(context, parts, 1, left, top, 0);
  drawPlate(context, parts, 2, left, top, 0);
  context.save();
  context.beginPath();
  context.rect(left, top, SHEET.w * paint, SHEET.h);
  context.clip();
  drawPlate(context, parts, 3, left, top, 0);
  context.restore();
}
/** Two clips with a time of their own: quick wings, slow breath. */
function drawClip(context: Context, owl: Picture, { left, top, round }: Easel) {
  const clip = round - PAINT;
  const isFlying = clip < FLY;
  const frame = isFlying ? loop(clip, STEP, FRAMES) : loop(clip, 0.26, 4);
  const row = isFlying ? OWL_ROW.fly : OWL_ROW.rest;
  const height = isFlying
    ? top + 28 + Math.sin(clip * 3) * 2
    : top + SHEET.h - 30;
  context.save();
  context.beginPath();
  context.rect(left + 1, top + 1, SHEET.w - 2, SHEET.h - 2);
  context.clip();
  drawOwl(context, owl, row, frame, left + SHEET.w / 2, height);
  context.restore();
}

function drawStudio(
  context: Context,
  art: HarbourArt,
  pane: Pane,
  { owl, isOld, age, poked, from }: Show
) {
  const { w, h, ground } = pane;
  const isSmall = w < 180;
  const foot = h - ground;
  drawEarth(context, art, pane, 0);
  const rise = Math.round((1 - settle(clamp(age / 0.4))) * 130);
  const x = Math.round((w - EASEL.w) / 2) - (isSmall ? 0 : 4);
  const y = foot + 3 - EASEL.h + (isSmall ? 14 : 0);
  // A click spreads the layers again.
  const clock = poked < age ? poked + 1.3 : age;
  const round = clock < ROUND ? clock : 1.3 + wrap(clock - ROUND, ROUND - 1.3);
  const { parts } = layersOf(owl);
  const joined = smooth(clamp((round - SPREAD) / (JOIN - SPREAD)));
  const opened = clock > ROUND || poked < age ? clamp((round - 1.3) / 0.4) : 1;
  const spread = (1 - joined) * smooth(opened);
  context.save();
  context.beginPath();
  context.rect(0, 0, w, foot + 6);
  context.clip();
  put(context, art.game, EASEL, x, y + rise);
  context.restore();
  const paint = clamp((round - JOIN) / (PAINT - JOIN));
  const [left, top] = [x + SHEET.x, y + SHEET.y];
  const sheet = { left, top, round, paint };
  if (joined < 1) {
    drawSpread(context, parts, sheet, { age, from, spread, isSmall, w });
  } else if (paint < 1) {
    drawPainting(context, parts, sheet);
  } else {
    drawPlate(context, parts, 0, left, top, 1);
    drawClip(context, owl, sheet);
  }
  put(context, art.game, PALETTE, x - (isSmall ? 30 : 40), foot - 24 + rise);
  drawBurst(context, art, "star", w / 2, top + 26, (round - JOIN) / 0.5);
  const away = clamp((round - PAINT) / 0.5);
  const comes = clamp((round - JOIN + 0.35) / 0.35);
  if (comes > 0 && away < 1) {
    // The tip of the brush lies at the lower left of its picture.
    const stroke = Math.sin(paint * Math.PI * 7) * 17;
    const tipX = left + 4 + paint * (SHEET.w - 8);
    const tipY = top + 27 + stroke;
    const out = (1 - easeOut(comes)) * 90 + away * away * 120;
    put(context, art.game, BRUSH, tipX + out, tipY - BRUSH.h - out * 0.6);
  }
  if (isOld && joined === 1) {
    drawPennant(context, art, left + SHEET.w - 6, top + 4, age * 1000);
  }
}

/** Paints one of the three quiet formats; the pane clips it. */
export function drawShow(
  context: Context,
  art: HarbourArt,
  format: Exclude<Format, "Godot 4">,
  pane: Pane,
  show: Show
) {
  if (format === "PNG") {
    drawGallery(context, art, pane, show);
  } else if (format === "Sheet") {
    drawStrip(context, art, pane, show);
  } else {
    drawStudio(context, art, pane, show);
  }
}
/** The age at which a still picture tells the most. */
export const POSED: Record<Exclude<Format, "Godot 4">, number> = {
  PNG: 9.6,
  Sheet: 6.4,
  Aseprite: 2,
};
