// Pixel math for BlockResolve: mosaic averaging and an ordered (Bayer)
// dither variant. Pure functions over ImageData so the component only
// decides which level to draw.

export type BlockResolveImage =
  | string
  | HTMLCanvasElement
  | HTMLImageElement
  | ImageBitmap;

export type BlockResolveMode = "mosaic" | "dither";

// 4x4 Bayer matrix, values 0..15.
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const DITHER_MIN_LEVELS = 2;
const DITHER_MAX_LEVELS = 24;
const pendingReads = new Map<string, Promise<ImageData>>();

async function readPixels(image: BlockResolveImage): Promise<ImageData> {
  let source: HTMLImageElement | HTMLCanvasElement | ImageBitmap;
  let width = 0;
  let height = 0;
  if (typeof image === "string") {
    const element = new Image();
    element.decoding = "async";
    element.crossOrigin = "anonymous";
    element.src = image;
    await element.decode();
    source = element;
    width = element.naturalWidth;
    height = element.naturalHeight;
  } else if (image instanceof HTMLImageElement) {
    source = image;
    width = image.naturalWidth;
    height = image.naturalHeight;
  } else {
    source = image;
    ({ width, height } = image);
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Canvas 2D is not available");
  }
  ctx.drawImage(source, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** Reads any supported image source into ImageData at its natural size. */
export async function loadPixels(image: BlockResolveImage): Promise<ImageData> {
  if (typeof image !== "string") {
    return await readPixels(image);
  }
  const pending = pendingReads.get(image);
  if (pending) {
    return await pending;
  }
  const read = readPixels(image).finally(() => {
    pendingReads.delete(image);
  });
  pendingReads.set(image, read);
  return await read;
}

/**
 * Cell size (in source pixels) for a resolving step. The counter is linear;
 * the cell shrinks geometrically from `startCell` to 1 along `ease`, so the
 * coarse levels pass quickly and the last steps fine-tune.
 */
export function cellForStep(
  step: number,
  steps: number,
  startCell: number,
  ease: (progress: number) => number
) {
  if (step >= steps - 1 || startCell <= 1) {
    return 1;
  }
  const progress = ease(step / (steps - 1));
  return Math.max(1, Math.round(startCell ** (1 - progress)));
}

interface Average {
  r: number;
  g: number;
  b: number;
  a: number;
}

function averageCell(
  src: ImageData,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): Average {
  const { data, width } = src;
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  let count = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * width + x) * 4;
      const alpha = data[i + 3] ?? 0;
      r += (data[i] ?? 0) * alpha;
      g += (data[i + 1] ?? 0) * alpha;
      b += (data[i + 2] ?? 0) * alpha;
      a += alpha;
      count += 1;
    }
  }
  if (a === 0) {
    return { a: 0, b: 0, g: 0, r: 0 };
  }
  return { a: a / count, b: b / a, g: g / a, r: r / a };
}

function quantize(value: number, levels: number, threshold: number) {
  const steps = levels - 1;
  const level = Math.round((value / 255) * steps + threshold);
  return (Math.min(steps, Math.max(0, level)) / steps) * 255;
}

/**
 * Draws one resolve level into `out`. `cell` is the block size in source
 * pixels; `progress` (0..1) only matters for dither, where the number of
 * tone levels grows as the image sharpens.
 */
export function renderLevel(
  src: ImageData,
  out: ImageData,
  cell: number,
  mode: BlockResolveMode,
  progress: number
) {
  const { width, height } = src;
  if (cell <= 1 && (mode === "mosaic" || progress >= 1)) {
    out.data.set(src.data);
    return;
  }
  const levels = Math.round(
    DITHER_MIN_LEVELS + (DITHER_MAX_LEVELS - DITHER_MIN_LEVELS) * progress
  );
  const target = out.data;
  for (let y0 = 0; y0 < height; y0 += cell) {
    const y1 = Math.min(height, y0 + cell);
    for (let x0 = 0; x0 < width; x0 += cell) {
      const x1 = Math.min(width, x0 + cell);
      const avg = averageCell(src, x0, y0, x1, y1);
      let { r, g, b } = avg;
      if (mode === "dither") {
        const cx = (x0 / cell) % 4;
        const cy = (y0 / cell) % 4;
        const threshold = ((BAYER_4[cy * 4 + cx] ?? 0) + 0.5) / 16 - 0.5;
        r = quantize(r, levels, threshold);
        g = quantize(g, levels, threshold);
        b = quantize(b, levels, threshold);
      }
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const i = (y * width + x) * 4;
          target[i] = r;
          target[i + 1] = g;
          target[i + 2] = b;
          target[i + 3] = avg.a;
        }
      }
    }
  }
}
