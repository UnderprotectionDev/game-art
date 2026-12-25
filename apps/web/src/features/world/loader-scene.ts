import { disc, noise } from "./draw";
import type { Picture } from "./images";
import { Dawn, inked } from "./loader-dawn";
import { LoaderFight } from "./loader-fight";

type Context = CanvasRenderingContext2D;
type Point = readonly [number, number];
interface Box {
  u: number;
  v: number;
  w: number;
  h: number;
}
interface Layout {
  isWide: boolean;
  /** Between the feet of the wizard. */
  feet: Point;
  /** Left and top edge of the bar. */
  bar: Point;
}
/** One set of pictures: the world as it is, or without its colours. */
interface Paint {
  sheet: Picture;
  sky: Picture;
}

/** Cuts of `loader.webp` that stand still; the fighters have their own rows. */
const CLIFF: Box = { u: 640, v: 810, w: 300, h: 190 };
const BAR: Box = { u: 1048, v: 520, w: 264, h: 44 };
const MOON: Box = { u: 1664, v: 416, w: 84, h: 86 };
const MILKY: Box = { u: 1320, v: 520, w: 151, h: 71 };
const ISLE: Box = { u: 1280, v: 720, w: 240, h: 200 };
const SMALL: Box = { u: 0, v: 840, w: 96, h: 88 };
/** Two seas of clouds, each drifting at its own speed. */
const FAR: Box = { u: 640, v: 720, w: 640, h: 90 };
const NEAR: Box = { u: 0, v: 720, w: 640, h: 120 };
/** The small islands: place from the sun and the horizon, and their cell. */
const ISLES = [
  { cell: 0, x: -138, y: -196 },
  { cell: 1, x: 88, y: -52 },
  { cell: 2, x: 58, y: -188 },
] as const;
/** The sun of `loader-sky.webp`, on its horizon. */
const SUN = { x: 620, y: 400 };
/** Where the wizard stands on the cliff, and the light of its lantern. */
const STAND = { x: 218, y: 101 };
const LANTERN = { x: 93, y: 54 };
/** The empty slot of the bar, from its left and top edge. */
const SLOT = { x: 38, y: 17, w: 189, h: 11 };
const HEALTH = [
  "#ffd9c9",
  "#ff9d8c",
  "#ff6b6b",
  "#ff6b6b",
  "#f2455c",
  "#f2455c",
  "#e5304f",
  "#e5304f",
  "#c01f4a",
  "#c01f4a",
  "#971744",
  "#7a123c",
];

export const GLOW = ["#fffbe0", "#ffe08a", "#ffb23e", "#8ff4e4"];

function put(
  context: Context,
  image: Picture,
  { u, v, w, h }: Box,
  x: number,
  y: number
) {
  context.drawImage(image, u, v, w, h, Math.round(x), Math.round(y), w, h);
}

function star(context: Context, x: number, y: number, reach: number) {
  context.fillRect(x - reach, y, reach * 2 + 1, 1);
  context.fillRect(x, y - reach, 1, reach * 2 + 1);
}

/** The bar of a narrow screen lacks a piece of its middle. */
const barWidth = (width: number) => Math.min(BAR.w, width - 10);

/** Lays a strip without an end: every other piece may be mirrored. */
function lay(
  context: Context,
  image: Picture,
  { u, v, w, h }: Box,
  start: number,
  top: number,
  isMirrored: boolean
) {
  const { width } = context.canvas;
  for (
    let piece = Math.floor(-start / w);
    start + piece * w < width;
    piece += 1
  ) {
    const x = Math.round(start + piece * w);
    if (isMirrored && piece % 2 !== 0) {
      context.save();
      context.translate(x + w, 0);
      context.scale(-1, 1);
      context.drawImage(image, u, v, w, h, 0, top, w, h);
      context.restore();
    } else {
      context.drawImage(image, u, v, w, h, x, top, w, h);
    }
  }
}

/** The wizard wins the colours of the world back while it loads. */
export class LoaderScene {
  private readonly day: Paint;
  private readonly night: Paint;
  private readonly fight: LoaderFight;
  private readonly dawn = new Dawn();
  /** Health the bar still shows; it follows the blows a little later. */
  private shown = 1;

  private constructor(day: Paint, night: Paint) {
    this.day = day;
    this.night = night;
    this.fight = new LoaderFight(day.sheet);
  }

  public static async of(sheet: Picture, sky: Picture) {
    const night = { sheet: await inked(sheet), sky: await inked(sky) };
    return new LoaderScene({ sheet, sky }, night);
  }

  /** The spells of the arena may come later than the rest. */
  public learn(spells: Picture) {
    this.fight.spells = spells;
  }

  private static plan(width: number, height: number): Layout {
    const isWide = width > 300;
    const low = Math.max(0, height - 290) * 0.4;
    return {
      isWide,
      feet: isWide
        ? [
            Math.round(Math.min(STAND.x, width * 0.27)),
            Math.round(height - 74 - low),
          ]
        : [38, height - 119],
      bar: [Math.round((width - barWidth(width)) / 2), height - 50],
    };
  }

  /** Where the dragon was, for the light that opens the screen. */
  public static middle(width: number, height: number) {
    return LoaderFight.lair(width, LoaderScene.plan(width, height).feet);
  }

  /** The hand of the visitor gives colour back; a press sends a star. */
  public touch(x: number, y: number, time: number, isPress: boolean) {
    if (isPress) {
      this.fight.throwStar([x, y], time);
    } else {
      this.dawn.touch(x, y, 13, time);
    }
  }

  /** `won` is the time since the last blow, below zero before that. */
  public draw(context: Context, share: number, time: number, won: number) {
    const { width, height } = context.canvas;
    const { feet, bar } = LoaderScene.plan(width, height);
    const isStill = time === 0;
    context.imageSmoothingEnabled = false;
    context.clearRect(0, 0, width, height);
    const [shakeX, shakeY] = this.fight.shake(time, won);
    context.save();
    context.translate(shakeX, shakeY);
    LoaderScene.drawWorld(context, this.day, time);
    // The staff keeps a little of the light from the start.
    this.dawn.draw(
      context,
      LoaderScene.middle(width, height),
      isStill ? share : this.fight.given(share),
      time,
      (night) => {
        LoaderScene.drawWorld(night, this.night, time);
        this.drawStars(night, time);
      }
    );
    if (!isStill) {
      this.dawn.touch(feet[0] + 8, feet[1] - 30, 46, 0);
    }
    for (const [x, y] of this.fight.landed(time)) {
      this.dawn.touch(x, y, 34, time);
    }
    this.fight.draw(context, feet, share, time, won);
    context.restore();
    this.shown = isStill ? 1 - share : Math.max(1 - share, this.shown - 0.006);
    this.drawBar(context, bar, 1 - share, time);
  }

  /** The dragon in pieces, over everything else. */
  public drawShards(context: Context, won: number) {
    this.fight.drawShards(context, won);
  }

  private static drawWorld(
    context: Context,
    { sheet, sky }: Paint,
    time: number
  ) {
    const { width, height } = context.canvas;
    const { isWide, feet } = LoaderScene.plan(width, height);
    const [sunX] = LoaderScene.middle(width, height);
    const top = height - sky.height;
    const whole = { u: 0, v: 0, w: sky.width, h: sky.height };
    if (top > 0) {
      // A very tall screen goes on with the quiet top of the sky.
      context.drawImage(sky, SUN.x, 0, 1, 1, 0, 0, width, top);
    }
    lay(context, sky, whole, sunX - SUN.x, top, true);
    const horizon = top + SUN.y;
    for (const { cell, x, y } of ISLES) {
      const bob = Math.sin(time / 1500 + cell * 2) * 2;
      const box = { ...SMALL, u: SMALL.u + cell * SMALL.w };
      put(context, sheet, box, sunX + x, horizon + y + bob);
    }
    const isleX = isWide ? sunX - ISLE.w - 66 : -86;
    put(context, sheet, ISLE, isleX, horizon - 160 + Math.sin(time / 1900) * 2);
    const far = -((time * 0.004) % FAR.w);
    const near = -((time * 0.012) % NEAR.w);
    lay(context, sheet, FAR, far, height - 126, false);
    lay(context, sheet, NEAR, near, height - NEAR.h + 32, false);
    put(context, sheet, CLIFF, feet[0] - STAND.x, feet[1] - STAND.y);
    // The lantern flickers.
    context.fillStyle = "#ffb23e";
    context.globalAlpha = 0.12 + noise(Math.floor(time / 130), 3) * 0.06;
    for (const reach of [22, 13]) {
      disc(
        context,
        feet[0] - STAND.x + LANTERN.x,
        feet[1] - STAND.y + LANTERN.y,
        reach
      );
    }
    context.globalAlpha = 1;
  }

  /** The moon and the stars go with the night. */
  private drawStars(context: Context, time: number) {
    const { width, height } = context.canvas;
    const { sheet } = this.day;
    const isWide = width > 300;
    const moonX = isWide ? Math.round(width * 0.05) : -26;
    put(context, sheet, MOON, moonX, isWide ? 20 : 12);
    const milkyX = moonX + (isWide ? 74 : 60);
    put(context, sheet, MILKY, milkyX, 10);
    put(context, sheet, MILKY, milkyX + 230, -14);
    for (let index = 0; index < 90; index += 1) {
      const shine = Math.sin(time / 620 + index * 7);
      const x = Math.floor(noise(index, 5) * width);
      const y = Math.floor(noise(index, 6) ** 1.5 * height * 0.55);
      if (Math.hypot(x - moonX - 42, y - 62) < 50) {
        continue;
      }
      context.fillStyle = shine > 0.3 ? "#ffe9c4" : "#8a74cf";
      star(context, x, y, index % 9 === 0 && shine > 0 ? 2 : 0);
    }
  }

  private drawBar(
    context: Context,
    [x, y]: Point,
    health: number,
    time: number
  ) {
    const whole = barWidth(context.canvas.width);
    const wide = SLOT.w - (BAR.w - whole);
    const left = x + SLOT.x;
    const top = y + SLOT.y;
    context.fillStyle = "#0f1130";
    context.fillRect(left, top, wide, SLOT.h);
    const filled = Math.round(wide * health);
    // What the last blows took stays pale for a moment.
    context.fillStyle = "#ffe08a";
    context.fillRect(left, top, Math.round(wide * this.shown), SLOT.h);
    for (let row = 0; row < SLOT.h; row += 1) {
      const step = Math.floor((row / SLOT.h) * HEALTH.length);
      context.fillStyle = HEALTH[step] ?? "#e5304f";
      context.fillRect(left, top + row, filled, 1);
    }
    // A gleam runs through the health.
    const gleam = Math.round(((time / 1300) % 1.4) * wide);
    context.fillStyle = "rgba(255, 255, 255, 0.55)";
    for (let row = 0; row < SLOT.h; row += 1) {
      const at = gleam - row;
      if (at >= 0 && at + 5 < filled) {
        context.fillRect(left + at, top + row, 5, 1);
      }
    }
    if (filled > 1 && health < 1) {
      context.fillStyle = "#ffffff";
      context.fillRect(left + filled - 2, top, 2, SLOT.h);
    }
    const half = Math.floor(whole / 2);
    const end = whole - half;
    const { sheet } = this.day;
    put(context, sheet, { ...BAR, w: half }, x, y);
    const rest = { ...BAR, u: BAR.u + BAR.w - end, w: end };
    put(context, sheet, rest, x + half, y);
  }
}
