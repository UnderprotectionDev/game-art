import { noise } from "./draw";
import type { View } from "./draw";
import type { Picture } from "./images";

type Context = CanvasRenderingContext2D;

/** Strength of the gust over a place, 0–1. Gusts roll across the map. */
function gust(x: number, y: number, time: number) {
  const front = Math.sin(x / 170 + y / 240 - time / 1900) * 0.5 + 0.5;
  const ripple = Math.sin(x / 46 + y / 90 - time / 560) * 0.5 + 0.5;
  return front ** 1.2 * (0.55 + ripple * 0.45);
}

/** Cell and foot of one tuft in `blades.webp`; six columns bend it. */
const TUFT = { w: 28, h: 22, x: 14, y: 20, bends: 6 };
const UPRIGHT = 1;
/** Edge of the map block that one pixel of `growth.webp` stands for. */
const PLOT = 8;

/** Frame of a tuft: grass leans with the gust and swings back behind it. */
function bendAt(x: number, y: number, time: number) {
  const swing = Math.sin(time / 640 - x / 34 - y / 60) * 0.55;
  const bend = Math.round(1.1 + swing + gust(x, y, time) * 3.9);
  return Math.min(TUFT.bends - 1, Math.max(0, bend));
}

function drawTuft(
  context: Context,
  sheet: Picture,
  { u, v }: { u: number; v: number },
  bend: number,
  left: number,
  top: number
) {
  context.drawImage(
    sheet,
    u + bend * TUFT.w,
    v,
    TUFT.w,
    TUFT.h,
    left - TUFT.x,
    top - TUFT.y,
    TUFT.w,
    TUFT.h
  );
}

/** Tufts before the foot of a prop: prop, place on it, region and shape. */
export type Skirt = [
  prop: number,
  x: number,
  y: number,
  region: number,
  shape: number,
];

/** Grass, or a little snow or sand, that grows up against a prop. */
export function drawSkirt(
  context: Context,
  sheet: Picture,
  skirts: Skirt[],
  { x, y }: { x: number; y: number },
  view: View,
  time: number,
  still: boolean
) {
  for (const [, offsetX, offsetY, region, shape] of skirts) {
    const cut = { u: shape * TUFT.bends * TUFT.w, v: region * TUFT.h };
    drawTuft(
      context,
      sheet,
      cut,
      still ? UPRIGHT : bendAt(x + offsetX, y + offsetY, time),
      Math.round(x - view.x) + offsetX,
      Math.round(y - view.y) + offsetY
    );
  }
}

interface Tuft {
  x: number;
  y: number;
  u: number;
  v: number;
  /** Grows along the road, so it waits for the road to be drawn. */
  isEdge: boolean;
}

/** Every tuft of grass on the map, moved by the wind. */
export class Grass {
  private readonly rows: Tuft[][] = [];

  public constructor(growth: Picture) {
    const canvas = document.createElement("canvas");
    canvas.width = growth.width;
    canvas.height = growth.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      return;
    }
    context.drawImage(growth, 0, 0);
    const { width, height } = canvas;
    const { data } = context.getImageData(0, 0, width, height);
    for (let row = 0; row < height; row += 1) {
      const tufts: Tuft[] = [];
      for (let column = 0; column < width; column += 1) {
        const i = (row * width + column) * 4;
        const kind = (data[i] ?? 0) - 1;
        const offset = data[i + 1] ?? 0;
        if (kind >= 0) {
          tufts.push({
            x: column * PLOT + (offset % PLOT),
            y: row * PLOT + Math.floor(offset / PLOT),
            u: (kind % 16) * TUFT.bends * TUFT.w,
            v: Math.floor(kind / 16) * TUFT.h,
            isEdge: (data[i + 2] ?? 0) > 0,
          });
        }
      }
      this.rows.push(tufts.toSorted((a, b) => a.y - b.y));
    }
  }

  public draw(
    context: Context,
    sheetAt: (x: number, y: number) => Picture,
    view: View,
    front: number,
    time: number,
    still: boolean,
    /** Map rows to draw, when it is not the whole window. */
    [first, last]: readonly [number, number] = [0, Infinity]
  ) {
    const from = Math.max(first, view.y - PLOT);
    const until = Math.min(last, view.y + view.height + TUFT.h);
    const top = Math.max(0, Math.floor(from / PLOT));
    const bottom = Math.max(top, Math.ceil(until / PLOT));
    for (const tufts of this.rows.slice(top, bottom)) {
      for (const { x, y, u, v, isEdge } of tufts) {
        const left = x - view.x;
        const isHidden = isEdge && !still && y > front - 110;
        if (left < -TUFT.w || left > view.width + TUFT.w || isHidden) {
          continue;
        }
        const bend = still ? UPRIGHT : bendAt(x, y, time);
        drawTuft(
          context,
          sheetAt(x, y),
          { u, v },
          bend,
          Math.round(left),
          Math.round(y - view.y)
        );
      }
    }
  }
}

/** Share of a plant that is crown, from the top; the rest stands still. */
const CROWNS: Partial<Record<string, number>> = {
  oak: 0.6,
  maple: 0.62,
  willow: 0.8,
  fir: 0.88,
  "snow-pine": 0.88,
  palm: 0.55,
  bush: 0.7,
  wildflowers: 0.75,
  "glow-plant": 0.6,
};

export const isPlant = (kind: string) => CROWNS[kind] !== undefined;

interface Plant {
  kind: string;
  u: number;
  v: number;
  w: number;
  h: number;
  x: number;
  y: number;
}

/** Art pixels of crown for every bough that moves by itself. */
const BOUGH = 330;

/**
 * Draws a plant as it is, then its boughs again a pixel further on where the
 * gust passes. The trunk and the outline hold, only the leaves stir.
 */
export function drawPlant(
  context: Context,
  sheet: Picture,
  { kind, u, v, w, h, x, y }: Plant,
  left: number,
  top: number,
  time: number
) {
  context.drawImage(sheet, u, v, w, h, left, top, w, h);
  const crown = h * (CROWNS[kind] ?? 0);
  const count = Math.max(3, Math.round((w * crown) / BOUGH));
  for (let bough = 0; bough < count; bough += 1) {
    const seed = noise(x + bough * 3, y + bough);
    const middleX = Math.round(w * (0.12 + noise(bough, x) * 0.76));
    const middleY = Math.round(crown * (0.06 + noise(y, bough) * 0.88));
    const force = gust(x + middleX, y + middleY, time);
    const stir = Math.sin(time / (420 + seed * 260) + seed * 40);
    const push = force * 1.7 + stir * (0.35 + force * 0.4);
    const across = Math.min(2, Math.max(0, Math.round(push)));
    if (across === 0) {
      continue;
    }
    const down = force > 0.55 && stir > 0 ? 1 : 0;
    const reach = 5 + Math.round(seed * 4);
    // Three strips make a rounded patch, so no straight edge shows.
    for (const [from, high, half] of [
      [-reach, 3, reach - 3],
      [3 - reach, reach * 2 - 6, reach],
      [reach - 3, 3, reach - 3],
    ] as const) {
      const cutX = Math.max(0, middleX - half);
      const cutY = Math.max(0, middleY + from);
      const wide = Math.min(w, middleX + half) - cutX;
      const tall = Math.min(h, middleY + from + high) - cutY;
      if (wide > 0 && tall > 0) {
        context.drawImage(
          sheet,
          u + cutX,
          v + cutY,
          wide,
          tall,
          left + cutX + across,
          top + cutY + down,
          wide,
          tall
        );
      }
    }
  }
}

export interface Tree extends Plant {
  base: number;
  leaves: string[];
}

const GREEN = ["#8cb24c", "#4aa254", "#c6de78"];
const FALLING: Partial<Record<string, string[]>> = {
  oak: GREEN,
  maple: ["#e0702f", "#f0b040", "#c2452d"],
  willow: ["#7ec0a8", "#4a9280", "#b8e0c8"],
};

/** Colours of the leaves a tree lets go, or `null` when it keeps them. */
export function leavesOf(kind: string, region: string) {
  if (kind === "oak" && region === "dawn") {
    return ["#ffc4cc", "#ff9ab4", "#fff0e8"];
  }
  return FALLING[kind] ?? null;
}

/** Leaves that let go of the crowns, drift with the wind and settle. */
export function drawLeaves(
  context: Context,
  trees: Tree[],
  view: View,
  front: number,
  time: number
) {
  for (const [index, { x, y, w, h, base, leaves }] of trees.entries()) {
    if (
      base > front - 150 ||
      y > view.y + view.height ||
      base < view.y - 20 ||
      x > view.x + view.width ||
      x + w < view.x - 70
    ) {
      continue;
    }
    for (let leaf = 0; leaf < 4; leaf += 1) {
      const seed = noise(index, leaf + 51);
      const turn = time / (5200 + seed * 3600) + seed * 9;
      const age = turn % 1;
      // Every fall starts from another twig.
      const twig = noise(index * 7 + leaf, Math.floor(turn));
      const fall = Math.min(1, age / 0.82);
      const from = y + h * (0.2 + twig * 0.35);
      const ground = base + 3 + seed * 16;
      const swing = Math.sin(fall * 13 + leaf) * 6 * (1 - fall * 0.5);
      const left = x + w * (0.15 + twig * 0.7) + fall * 44 + swing - view.x;
      const top = from + (ground - from) * fall ** 1.25 - view.y;
      const isFlat = fall === 1 || Math.sin(fall * 22 + leaf) > 0;
      context.globalAlpha = age > 0.94 ? 0.5 : 1;
      context.fillStyle = leaves[leaf % leaves.length] ?? "#fff";
      context.fillRect(
        Math.round(left),
        Math.round(top),
        isFlat ? 3 : 2,
        isFlat ? 2 : 3
      );
    }
  }
  context.globalAlpha = 1;
}
