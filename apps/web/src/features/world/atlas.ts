import { ROAD, STOPS } from "./atlas-road";
import type { Point } from "./route";

const WIDTH = 512;
const HEIGHT = 384;
/** How far the wizard sees from the road, in atlas pixels. */
const SIGHT = 46;

/** Road index the walk has reached; `STOPS` holds one per stop. */
function roadAt(passed: number) {
  const index = Math.min(STOPS.length - 1, Math.max(0, Math.floor(passed)));
  const from = STOPS[index] ?? 0;
  const to = STOPS[index + 1] ?? from;
  return from + (to - from) * (passed - index);
}

export function placeAt(passed: number): Point {
  const at = roadAt(passed);
  const index = Math.floor(at);
  const [ax, ay] = ROAD[index] ?? [0, 0];
  const [bx, by] = ROAD[index + 1] ?? [ax, ay];
  return [ax + (bx - ax) * (at - index), ay + (by - ay) * (at - index)];
}

/** Position of a beat's pin on the whole map, in percent. */
export function pinOf(beat: number): Point {
  const [x, y] = placeAt(beat + 1);
  return [(x / WIDTH) * 100, (y / HEIGHT) * 100];
}

const fogs = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

/** Ground nobody has walked yet: the same relief under a night-blue haze. */
function fogOf(atlas: HTMLImageElement) {
  const known = fogs.get(atlas);
  if (known) {
    return known;
  }
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (context) {
    context.drawImage(atlas, 0, 0);
    context.globalCompositeOperation = "saturation";
    context.fillStyle = "hsl(230 22% 50%)";
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.globalCompositeOperation = "source-over";
    context.fillStyle = "rgba(22, 24, 52, 0.5)";
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }
  fogs.set(atlas, canvas);
  return canvas;
}

/** A flag on the stop ahead. */
function drawNext(
  context: CanvasRenderingContext2D,
  passed: number,
  left: number,
  top: number
) {
  const [x, y] = placeAt(Math.min(STOPS.length - 1, Math.floor(passed) + 1));
  const flagX = Math.round(x - left);
  const flagY = Math.round(y - top);
  context.fillStyle = "#14101e";
  context.fillRect(flagX - 1, flagY - 13, 10, 8);
  context.fillRect(flagX - 1, flagY - 13, 3, 14);
  context.fillStyle = "#f2efe6";
  context.fillRect(flagX, flagY - 12, 1, 12);
  context.fillStyle = "#e5484d";
  context.fillRect(flagX + 1, flagY - 12, 7, 6);
}

/** The wizard as an arrow that points along the road. */
function drawMarker(
  context: CanvasRenderingContext2D,
  passed: number,
  left: number,
  top: number
) {
  const [x, y] = placeAt(passed);
  const [aheadX, aheadY] = placeAt(Math.min(STOPS.length - 1, passed + 0.12));
  const [backX, backY] = placeAt(Math.max(0, passed - 0.12));
  const angle = Math.atan2(aheadY - backY, aheadX - backX);
  const eighth = Math.round(angle / (Math.PI / 8)) * (Math.PI / 8);
  context.save();
  context.translate(Math.round(x - left) + 1, Math.round(y - top) + 1);
  context.rotate(eighth);
  for (const [size, colour] of [
    [9, "#14101e"],
    [6.5, "#ffffff"],
    [4, "#3b82f6"],
  ] as const) {
    context.fillStyle = colour;
    context.beginPath();
    context.moveTo(size * 1.1, 0);
    context.lineTo(-size * 0.8, size * 0.8);
    context.lineTo(-size * 0.35, 0);
    context.lineTo(-size * 0.8, -size * 0.8);
    context.fill();
  }
  context.restore();
}

/** Draws the part of the atlas that starts at `left`, `top`. */
export function drawMap(
  context: CanvasRenderingContext2D,
  atlas: HTMLImageElement,
  passed: number,
  left: number,
  top: number
) {
  const { width, height } = context.canvas;
  const at = roadAt(passed);
  context.imageSmoothingEnabled = false;
  context.drawImage(fogOf(atlas), -left, -top);
  context.save();
  context.beginPath();
  for (const [index, [x, y]] of ROAD.entries()) {
    const isNear = Math.abs(x - left - width / 2) < width / 2 + SIGHT;
    if (index > at + 1 || index % 2 === 1 || !isNear) {
      continue;
    }
    for (let row = -SIGHT; row < SIGHT; row += 4) {
      const half = Math.round(Math.sqrt(SIGHT ** 2 - row ** 2) / 4) * 4;
      context.rect(
        Math.round(x / 4) * 4 - half - left,
        Math.round(y / 4) * 4 + row - top,
        half * 2,
        4
      );
    }
  }
  context.clip();
  context.drawImage(atlas, -left, -top);
  context.restore();
  for (const [index, [x, y]] of ROAD.entries()) {
    const isWalked = index <= at;
    context.fillStyle = "#14101e";
    context.fillRect(Math.round(x - left) - 2, Math.round(y - top) - 2, 5, 5);
    context.fillStyle = isWalked ? "#ff8a3c" : "#f2efe6";
    context.fillRect(Math.round(x - left) - 1, Math.round(y - top) - 1, 3, 3);
  }
  if (height < HEIGHT) {
    drawNext(context, passed, left, top);
  }
  drawMarker(context, passed, left, top);
}
