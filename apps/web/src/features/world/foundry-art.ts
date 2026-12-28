import type { Cut } from "./choices";
import type { View } from "./draw";
import type { Picture } from "./images";
import type { Point } from "./route";

export type Context = CanvasRenderingContext2D;

/** The wizard's ground line at this stop; everything is placed around it. */
export const GROUND = 1770;
/** Ground points of the kilns, left to right. */
export const KILNS: Point[] = [
  [156, 1745],
  [220, 1745],
  [366, 1745],
  [430, 1745],
];
/** Where each dragonet sits, clear of the glass of its kiln. */
export const SEATS: Point[] = [
  [150, 1778],
  [226, 1778],
  [367, 1778],
  [437, 1778],
];
/** The two stokers, each between a pair of kilns. */
export const STOKERS: Point[] = [
  [188, 1766],
  [398, 1766],
];

/** A piece of `foundry.webp`: its frames lie side by side. */
export interface Piece extends Cut {
  /** Where it stands, as its foot in the middle of the base. */
  at: Point;
  /** Foot inside the cut. */
  foot: Point;
}

const cut = (
  [u, v, w, h]: [number, number, number, number],
  foot: Point,
  at: Point
): Piece => ({ u, v, w, h, foot, at });

export const CRUCIBLE = cut([0, 0, 116, 118], [24, 115], [404, 1651]);
export const FORGE = cut([0, 118, 152, 136], [70, 135], [52, 1772]);
export const SPRING = cut([0, 254, 112, 106], [56, 104], [524, 1760]);
export const EASEL = cut([672, 254, 56, 60], [25, 59], [326, 1768]);
export const GOBLIN = { u: 0, v: 360, w: 48, h: 48 };
export const SMOKE = { u: 384, v: 360, w: 48, h: 64 };
export const TORTOISE = { u: 768, v: 360, w: 72, h: 48 };
export const CART = { u: 768, v: 408, w: 56, h: 44 };
const RAIL = { u: 992, v: 408, w: 64, h: 18 };
export const BIRD = { u: 992, v: 426, w: 32, h: 32 };
export const BUBBLE = { u: 992, v: 458, w: 24, h: 24 };
export const EGG = { u: 1136, v: 458, w: 18, h: 22 };
export const HEAP = { u: 1160, v: 458, w: 76, h: 34 };
/** Cells of `kilns.webp`: hot, six at work, four failed, cold. */
export const KILN = { w: 66, h: 84, hot: 0, work: 1, failed: 7, cold: 11 };

/** First row of the rails, and the line the wheels stand on. */
const TRACK = 1652;
export const WHEELS = TRACK + 17;
const RAILS = { from: 84, tiles: 6 };
export const HEAPS: Point[] = [
  [78, 1797],
  [511, 1797],
];
/** Middle of the pool the spring falls into, and half its size. */
export const POOL = { x: 524, y: 1737, w: 33, h: 14 };

const SHADE = "14, 10, 40";
/** Foot, half its width and depth of the shadow under what stands here. */
const SHADES: [x: number, y: number, half: number, deep: number][] = [
  [48, 1772, 66, 7],
  [404, 1651, 16, 4],
  [443, 1651, 34, 5],
  [525, 1760, 50, 6],
  ...HEAPS.map(([x, y]): [number, number, number, number] => [x, y, 37, 4]),
  ...KILNS.map(([x, y]): [number, number, number, number] => [x, y, 34, 5]),
];

export function drawFrame(
  context: Context,
  art: Picture,
  { u, v, w, h }: Cut,
  column: number,
  row: number,
  x: number,
  y: number
) {
  context.drawImage(
    art,
    u + column * w,
    v + row * h,
    w,
    h,
    Math.round(x),
    Math.round(y),
    w,
    h
  );
}

/** One frame of a standing piece, `lift` pixels above its place. */
export function drawPiece(
  context: Context,
  art: Picture,
  piece: Piece,
  frame: number,
  view: View,
  lift = 0
) {
  const [x, y] = piece.at;
  const [footX, footY] = piece.foot;
  drawFrame(
    context,
    art,
    piece,
    frame,
    0,
    x - footX - view.x,
    y - footY - view.y - lift
  );
}

/** A shadow in two hard steps, longer to the right like the light asks. */
export function drawShadow(
  context: Context,
  x: number,
  y: number,
  half: number,
  deep = 3
) {
  const left = Math.round(x);
  const top = Math.round(y);
  context.fillStyle = `rgba(${SHADE}, 0.3)`;
  context.fillRect(left - half, top - deep + 1, half * 2 + 5, deep + 1);
  context.fillRect(left - half + 5, top - deep - 1, half * 2 - 2, deep + 5);
}

/** Earth over the old lava, the rails, and a shadow under everything. */
export function drawGroundwork(
  context: Context,
  art: Picture,
  soil: Picture,
  view: View,
  /** World row up to which the town stands and throws shadows. */
  front: number
) {
  context.drawImage(soil, -view.x, 1541 - view.y);
  for (let tile = 0; tile < RAILS.tiles; tile += 1) {
    const isLast = tile === RAILS.tiles - 1;
    const middle = isLast ? 2 : 0;
    drawFrame(
      context,
      art,
      RAIL,
      tile === 0 ? 1 : middle,
      0,
      RAILS.from + tile * RAIL.w - view.x,
      TRACK - view.y
    );
  }
  for (const [x, y, half, deep] of SHADES) {
    if (front > y + 80) {
      drawShadow(context, x - view.x, y - view.y, half, deep);
    }
  }
}

/** Every kiln frame as a flat brass shape: the rim of the one pointed at. */
export function rimOf(kilns: Picture) {
  const canvas = document.createElement("canvas");
  canvas.width = kilns.width;
  canvas.height = kilns.height;
  const context = canvas.getContext("2d");
  if (!context) {
    return canvas;
  }
  context.drawImage(kilns, 0, 0);
  context.globalCompositeOperation = "source-in";
  context.fillStyle = "#ffe08a";
  context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}
