import { disc, noise } from "./draw";
import type { Picture } from "./images";
import { LoaderFight } from "./loader-fight";

interface Box {
  u: number;
  v: number;
  w: number;
  h: number;
}
interface Layout {
  /** Left and top edge of each piece. */
  cliff: readonly [number, number];
  bar: readonly [number, number];
}

/** Cuts of `loader.webp` that stand still; the fighters have their own rows. */
const CLIFF: Box = { u: 620, v: 380, w: 200, h: 118 };
const BAR: Box = { u: 620, v: 498, w: 190, h: 29 };
const MOON: Box = { u: 830, v: 380, w: 84, h: 86 };
const MILKY: Box = { u: 805, v: 530, w: 151, h: 71 };
/** Two seas of clouds, each drifting at its own speed. */
const CLOUDS = [
  { box: { u: 0, v: 672, w: 396, h: 118 }, rise: 60, speed: 0.004 },
  { box: { u: 396, v: 672, w: 396, h: 66 }, rise: 0, speed: 0.011 },
] as const;
/** Where the wizard stands on the cliff, between his feet. */
const STAND = { x: 106, y: 57 };
/** The lantern, from the corner of the cliff. */
const LANTERN = { x: 35, y: 27 };
/** The empty slot of the bar, from its left and top edge. */
const SLOT = { x: 35, y: 9, w: 132, h: 11 };
/** The sky, from the top down. */
const SKY = ["#120838", "#180a47", "#201056", "#2b1968", "#38247c"];

export const GLOW = ["#fffbe0", "#ffe08a", "#ffb23e", "#8ff4e4"];
function put(
  context: CanvasRenderingContext2D,
  image: Picture,
  { u, v, w, h }: Box,
  x: number,
  y: number
) {
  context.drawImage(image, u, v, w, h, Math.round(x), Math.round(y), w, h);
}

function star(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  reach: number
) {
  context.fillRect(x - reach, y, reach * 2 + 1, 1);
  context.fillRect(x, y - reach, 1, reach * 2 + 1);
}

/** A round glow with a combed rim, as if two shades were woven together. */
function glow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number
) {
  for (let row = -Math.floor(radius); row <= radius; row += 1) {
    const comb = [0, 7, 2, 11][((row % 4) + 4) % 4] ?? 0;
    const half = Math.sqrt(radius * radius - row * row) - comb;
    if (half > 0) {
      const left = Math.round(x - half);
      context.fillRect(left, Math.round(y) + row, Math.round(half * 2), 1);
    }
  }
}

/** The wizard fights a dragon in the night until the world is loaded. */
export class LoaderScene {
  private readonly sheet: Picture;
  private readonly fight: LoaderFight;
  /** Health the bar still shows; it follows the blows a little later. */
  private shown = 1;

  public constructor(sheet: Picture) {
    this.sheet = sheet;
    this.fight = new LoaderFight(sheet);
  }

  /** The spells of the arena may come later than the rest. */
  public learn(spells: Picture) {
    this.fight.spells = spells;
  }

  private static plan(width: number, height: number): Layout {
    const isWide = width > 300;
    return {
      cliff: [
        isWide ? Math.min(0, Math.round(width * 0.4) - CLIFF.w) : -80,
        // A tall screen would leave the fight at its feet.
        Math.round(
          height - CLIFF.h - (isWide ? 8 + Math.max(0, height - 290) * 0.4 : 58)
        ),
      ],
      bar: [Math.round((width - BAR.w) / 2), height - 40],
    };
  }

  private static feet(width: number, height: number) {
    const [x, y] = LoaderScene.plan(width, height).cliff;
    return [x + STAND.x, y + STAND.y] as const;
  }

  /** Where the dragon was, for the light that opens the screen. */
  public static middle(width: number, height: number) {
    return LoaderFight.lair(width, LoaderScene.feet(width, height));
  }

  /** `won` is the time since the dragon fell, below zero before that. */
  public draw(
    context: CanvasRenderingContext2D,
    share: number,
    time: number,
    won: number
  ) {
    const { width, height } = context.canvas;
    const { cliff, bar } = LoaderScene.plan(width, height);
    context.imageSmoothingEnabled = false;
    this.drawNight(context, won >= 0 ? 1 : 0, time);
    put(context, this.sheet, CLIFF, cliff[0], cliff[1]);
    // The lantern flickers.
    context.fillStyle = "#ffb23e";
    context.globalAlpha = 0.12 + noise(Math.floor(time / 130), 3) * 0.06;
    for (const reach of [22, 13]) {
      disc(context, cliff[0] + LANTERN.x, cliff[1] + LANTERN.y, reach);
    }
    context.globalAlpha = 1;
    this.fight.draw(context, LoaderScene.feet(width, height), share, time, won);
    this.shown =
      time === 0 ? 1 - share : Math.max(1 - share, this.shown - 0.006);
    this.drawBar(context, bar, 1 - share, time);
  }

  private drawNight(
    context: CanvasRenderingContext2D,
    light: number,
    time: number
  ) {
    const { width, height } = context.canvas;
    const { sheet } = this;
    const horizon = height - 100;
    for (const [index, colour] of SKY.entries()) {
      const from = Math.round((index / SKY.length) ** 1.2 * horizon);
      context.fillStyle = colour;
      context.fillRect(0, from, width, height - from);
      // Rows with gaps lead from one band of the sky to the next.
      for (let step = 1; step < 5; step += 1) {
        for (let x = (step % 2) * step; x < width; x += step * 2) {
          context.fillRect(x, from - step * 2, 1, 1);
        }
      }
    }
    const isWide = width > 300;
    const moonX = isWide ? Math.round(width * 0.05) : -26;
    put(context, sheet, MOON, moonX, isWide ? 20 : 12);
    const milkyX = moonX + (isWide ? 74 : 60);
    put(context, sheet, MILKY, milkyX, 10);
    put(context, sheet, MILKY, milkyX + 230, -14);
    for (let index = 0; index < 90; index += 1) {
      const shine = Math.sin(time / 620 + index * 7);
      const x = Math.floor(noise(index, 5) * width);
      const y = Math.floor(noise(index, 6) ** 1.3 * horizon);
      if (Math.hypot(x - moonX - 42, y - 62) < 50) {
        continue;
      }
      context.fillStyle = shine > 0.3 ? "#ffe9c4" : "#8a74cf";
      star(context, x, y, index % 9 === 0 && shine > 0 ? 2 : 0);
    }
    // Now and then a star falls.
    const fall = (time % 4200) / 700;
    if (fall < 1) {
      const turn = Math.floor(time / 4200);
      const fromX = (0.3 + noise(turn, 8) * 0.6) * width;
      const fromY = noise(turn, 9) * height * 0.25;
      for (let tail = 0; tail < 16; tail += 1) {
        context.globalAlpha = (1 - tail / 16) * (1 - fall);
        context.fillStyle = "#e9f6ff";
        context.fillRect(
          Math.round(fromX - fall * 90 + tail * 2),
          Math.round(fromY + fall * 45 - tail),
          2,
          1
        );
      }
      context.globalAlpha = 1;
    }
    // The fire lights up the sky behind the dragon.
    const [x, y] = LoaderScene.middle(width, height);
    context.fillStyle = light > 0 ? "#6f55d8" : "#b0367a";
    context.globalAlpha = 0.07 + light * 0.08;
    for (const reach of [176, 146, 116]) {
      glow(context, x, y, reach + Math.sin(time / 900) * 3);
    }
    context.globalAlpha = 1;
    for (const { box, rise, speed } of CLOUDS) {
      this.drawClouds(context, box, height - box.h - rise, time * speed);
    }
  }

  /** A sea of clouds without an end: every other piece is mirrored. */
  private drawClouds(
    context: CanvasRenderingContext2D,
    box: Box,
    top: number,
    shift: number
  ) {
    const { width, height } = context.canvas;
    const { u, v, w, h } = box;
    const from = Math.floor(shift / w);
    for (let piece = from; piece * w - shift < width; piece += 1) {
      const x = Math.round(piece * w - shift);
      if (piece % 2 === 0) {
        put(context, this.sheet, box, x, top);
      } else {
        context.save();
        context.translate(x + w, 0);
        context.scale(-1, 1);
        context.drawImage(this.sheet, u, v, w, h, 0, top, w, h);
        context.restore();
      }
    }
    if (top + h < height) {
      context.fillStyle = "#5443a6";
      context.fillRect(0, top + h, width, height - top - h);
    }
  }

  private drawBar(
    context: CanvasRenderingContext2D,
    [x, y]: readonly [number, number],
    health: number,
    time: number
  ) {
    const left = x + SLOT.x;
    const top = y + SLOT.y;
    context.fillStyle = "#0f1130";
    context.fillRect(left, top, SLOT.w, SLOT.h);
    const filled = Math.round(SLOT.w * health);
    // What the last blows took stays pale for a moment.
    context.fillStyle = "#ffe08a";
    context.fillRect(left, top, Math.round(SLOT.w * this.shown), SLOT.h);
    for (const [row, colour] of [
      "#ffd9c9",
      "#ff9d8c",
      "#ff6b6b",
      "#ff6b6b",
      "#f2455c",
      "#e5304f",
      "#e5304f",
      "#c01f4a",
      "#c01f4a",
      "#971744",
      "#7a123c",
    ].entries()) {
      context.fillStyle = colour;
      context.fillRect(left, top + row, filled, 1);
    }
    // A gleam runs through the health.
    const gleam = Math.round(((time / 1300) % 1.4) * SLOT.w);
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
    put(context, this.sheet, BAR, x, y);
  }
}
