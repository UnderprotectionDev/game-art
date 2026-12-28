import { noise } from "./draw";
import { breathe } from "./images";
import type { Picture } from "./images";

type Context = CanvasRenderingContext2D;

/** Side of the squares in which the colours come back. */
const TILE = 4;
/** What the dragon left of the world: ink, from the dark to the light. */
const INK = [
  "0d0a26",
  "15103a",
  "1f184f",
  "2b2266",
  "3a307e",
  "4d4196",
  "6658ad",
  "8478c4",
  "a79ddb",
  "cfc8ee",
].map((hex) =>
  [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16))
);
const RIM = ["#ffffff", "#fff1b0", "#ffc25a", "#ff8fa0"];
/** Milliseconds a square glows while its colour returns. */
const FLARE = 170;

function sheetOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Rows that lose their colours in one task. */
const BAND = 96;

/** The same picture without its colours, made in short tasks. */
export async function inked(image: Picture): Promise<Picture> {
  const canvas = sheetOf(image.width, image.height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    return image;
  }
  context.drawImage(image, 0, 0);
  for (let top = 0; top < canvas.height; top += BAND) {
    const rows = Math.min(BAND, canvas.height - top);
    const pixels = context.getImageData(0, top, canvas.width, rows);
    const { data } = pixels;
    for (let at = 0; at < data.length; at += 4) {
      const light =
        ((data[at] ?? 0) * 0.3 +
          (data[at + 1] ?? 0) * 0.59 +
          (data[at + 2] ?? 0) * 0.11) /
        256;
      const [red = 0, green = 0, blue = 0] =
        INK[Math.floor(light ** 1.25 * INK.length)] ?? [];
      data[at] = red;
      data[at + 1] = green;
      data[at + 2] = blue;
    }
    context.putImageData(pixels, 0, top);
    // oxlint-disable-next-line no-await-in-loop -- The browser draws in between.
    await breathe();
  }
  return canvas;
}

interface Square {
  column: number;
  row: number;
  /** Share of the fight that gives this square its colour back. */
  due: number;
}

/** Remembers which squares of the screen have their colours again. */
export class Dawn {
  private width = 0;
  private height = 0;
  private hole = sheetOf(1, 1);
  private night = sheetOf(1, 1);
  private queue: Square[] = [];
  private next = 0;
  private readonly open = new Set<number>();
  private flares: { x: number; y: number; at: number }[] = [];
  /** The wave runs after the blows. */
  private reach = 0;

  /** Starts anew on another screen; the colours spread from a point. */
  private fit(
    width: number,
    height: number,
    [x, y]: readonly [number, number]
  ) {
    if (this.width === width && this.height === height) {
      return;
    }
    this.width = width;
    this.height = height;
    this.hole = sheetOf(width, height);
    this.night = sheetOf(width, height);
    this.open.clear();
    this.flares = [];
    this.next = 0;
    this.queue = [];
    const far = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
    for (let row = 0; row * TILE < height; row += 1) {
      for (let column = 0; column * TILE < width; column += 1) {
        const away = Math.hypot(column * TILE - x, row * TILE - y) / far;
        // Rough at its rim, with a few squares far ahead of the wave.
        const due =
          away * 0.86 +
          noise(column, row) * 0.1 +
          noise(Math.floor(column / 4), Math.floor(row / 4)) * 0.1 -
          0.06;
        this.queue.push({ column, row, due });
      }
    }
    this.queue.sort((one, other) => one.due - other.due);
  }

  private uncover(column: number, row: number, time: number) {
    const key = row * 4096 + column;
    if (this.open.has(key)) {
      return;
    }
    this.open.add(key);
    const [x, y] = [column * TILE, row * TILE];
    this.hole.getContext("2d")?.fillRect(x, y, TILE, TILE);
    if (time > 0) {
      this.flares.push({ x, y, at: time });
    }
  }

  /** The hand of the visitor brings colour too. */
  public touch(x: number, y: number, radius: number, time: number) {
    const from = [
      Math.floor((x - radius) / TILE),
      Math.floor((y - radius) / TILE),
    ];
    const [firstColumn = 0, firstRow = 0] = from;
    const span = Math.ceil((radius * 2) / TILE);
    for (let row = firstRow; row <= firstRow + span; row += 1) {
      for (
        let column = firstColumn;
        column <= firstColumn + span;
        column += 1
      ) {
        const away = Math.hypot(
          (column + 0.5) * TILE - x,
          (row + 0.5) * TILE - y
        );
        const isInside = away < radius * (0.62 + noise(column, row) * 0.38);
        if (isInside && column >= 0 && row >= 0) {
          this.uncover(column, row, time);
        }
      }
    }
  }

  /**
   * Lays the night over the finished day where the dragon still holds the
   * colours. `paint` draws the inked world.
   */
  public draw(
    context: Context,
    centre: readonly [number, number],
    share: number,
    time: number,
    paint: (night: Context) => void
  ) {
    const { width, height } = context.canvas;
    this.fit(width, height, centre);
    this.reach =
      time === 0
        ? Math.max(this.reach, share)
        : this.reach + (share - this.reach) * 0.06;
    const isAll = share >= 1 && this.reach > 0.97;
    while (this.next < this.queue.length) {
      const square = this.queue[this.next];
      if (square === undefined || (square.due > this.reach && !isAll)) {
        break;
      }
      this.uncover(square.column, square.row, time);
      this.next += 1;
    }
    if (this.next < this.queue.length) {
      const night = this.night.getContext("2d");
      if (night) {
        night.imageSmoothingEnabled = false;
        paint(night);
        night.globalCompositeOperation = "destination-out";
        night.drawImage(this.hole, 0, 0);
        night.globalCompositeOperation = "source-over";
        context.drawImage(this.night, 0, 0);
      }
    }
    this.flares = this.flares.filter(({ at }) => time - at < FLARE);
    for (const { x, y, at } of this.flares) {
      const step = Math.floor(((time - at) / FLARE) * RIM.length);
      context.fillStyle = RIM[step] ?? "#fff";
      context.fillRect(x, y, TILE, TILE);
    }
  }
}
