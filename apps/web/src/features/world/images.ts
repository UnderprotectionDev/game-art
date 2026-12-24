import type { Recolour } from "./colour";

export type Picture = ImageBitmap | HTMLCanvasElement;

const images = new Map<string, Promise<ImageBitmap>>();

async function decode(src: string) {
  const response = await fetch(src);
  if (!response.ok) {
    throw new Error(`${src} did not load.`);
  }
  // Opened off the main thread; an <img> would hold up its first frame.
  return await createImageBitmap(await response.blob());
}

/** Loads each world image once, for the map and the panels. */
export async function loadImage(name: string) {
  const src = `/art/world/${name}.webp`;
  const known = images.get(src);
  if (known) {
    return await known;
  }
  const loading = decode(src);
  images.set(src, loading);
  return await loading;
}

/** The sheet as it comes back from a green screen: with a rim left on. */
export function fringed(image: Picture) {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  if (!context) {
    return image;
  }
  for (const [x, y] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const) {
    context.drawImage(image, x, y);
  }
  context.globalCompositeOperation = "source-in";
  context.fillStyle = "#3fd14a";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = "source-over";
  context.drawImage(image, 0, 0);
  return canvas;
}

/** Only the outermost pixels of every piece, in white: a pencil sketch. */
export function sketched(image: Picture) {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  const inside = document.createElement("canvas");
  inside.width = image.width;
  inside.height = image.height;
  const core = inside.getContext("2d");
  if (!context || !core) {
    return image;
  }
  core.drawImage(image, 0, 0);
  core.globalCompositeOperation = "destination-in";
  for (const [x, y] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const) {
    core.drawImage(image, x, y);
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = "destination-in";
  context.drawImage(image, 0, 0);
  context.globalCompositeOperation = "destination-out";
  context.drawImage(inside, 0, 0);
  return canvas;
}

/** A band of a larger picture. */
export interface Rows {
  top: number;
  height: number;
}

/** Rows repainted between two pauses, short enough to fit in a frame. */
const BAND = 220;

/**
 * Copies an image, or some rows of it, with every distinct colour passed
 * through `recolour`.
 * @yields {void} After every band, so a large map never holds up a frame.
 */
export function* repaintInBands(
  image: Picture,
  recolour: Recolour,
  rows?: Rows
) {
  const { top: first, height: tall } = rows ?? {
    top: 0,
    height: image.height,
  };
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = tall;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    return canvas;
  }
  context.drawImage(image, 0, -first);
  const known = new Map<number, number[]>();
  for (let top = 0; top < canvas.height; top += BAND) {
    const height = Math.min(BAND, canvas.height - top);
    const pixels = context.getImageData(0, top, canvas.width, height);
    const { data } = pixels;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) {
        continue;
      }
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      const key = r * 65_536 + g * 256 + b;
      let colour = known.get(key);
      if (!colour) {
        colour = recolour(r, g, b);
        known.set(key, colour);
      }
      data[i] = colour[0] ?? r;
      data[i + 1] = colour[1] ?? g;
      data[i + 2] = colour[2] ?? b;
    }
    context.putImageData(pixels, 0, top);
    yield;
  }
  return canvas;
}

/** The same in one go, for small sheets or when there is no time to wait. */
export function repaint(image: Picture, recolour: Recolour, rows?: Rows) {
  const bands = repaintInBands(image, recolour, rows);
  let step = bands.next();
  while (step.done !== true) {
    step = bands.next();
  }
  return step.value;
}
