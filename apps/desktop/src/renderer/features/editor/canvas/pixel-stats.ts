import type { StraightPixels } from "./pick-color";

/** Where a group of pixels sits, for copy like "top edge". */
type ImageEdge =
  | "top edge"
  | "bottom edge"
  | "left edge"
  | "right edge"
  | "interior";

export interface AlphaStats {
  width: number;
  height: number;
  opaque: number;
  partial: number;
  transparent: number;
  /** Partial pixels that look soft; nearly clear or solid ones do not. */
  soft: number;
  /** Partial pixels that already look solid. */
  nearlySolid: number;
  /** Visible-pixel counts per alpha band of 16 (0–15, 16–31, …, 240–255). */
  histogram: number[];
  /** Lowest and highest partial alpha, when any pixel is partial. */
  partialRange?: readonly [number, number];
  partialEdge?: ImageEdge;
  /** Straight alpha per pixel, row-major. */
  alpha: Uint8Array;
}

export interface PixelStats extends AlphaStats {
  /** Visible (alpha > 0) pixel count per lower-case `#rrggbb` color. */
  colors: ReadonlyMap<string, number>;
  /** The decoded straight RGBA the counts were read from. */
  pixels: StraightPixels;
}

/** The same visible image: fully transparent pixels match in any color. */
export function samePixels(a: StraightPixels, b: StraightPixels) {
  if (a.width !== b.width || a.height !== b.height) {
    return false;
  }
  for (let offset = 0; offset < a.data.length; offset += 4) {
    const alpha = a.data[offset + 3];
    if (
      alpha !== b.data[offset + 3] ||
      (alpha > 0 &&
        (a.data[offset] !== b.data[offset] ||
          a.data[offset + 1] !== b.data[offset + 1] ||
          a.data[offset + 2] !== b.data[offset + 2]))
    ) {
      return false;
    }
  }
  return true;
}

function rgbAt(data: Uint8ClampedArray, offset: number) {
  return data[offset] * 65_536 + data[offset + 1] * 256 + data[offset + 2];
}

function hex(rgb: number) {
  return `#${rgb.toString(16).padStart(6, "0")}`;
}

function hexAt(data: Uint8ClampedArray, offset: number) {
  return hex(rgbAt(data, offset));
}

function countColors(data: Uint8ClampedArray) {
  const counts = new Map<number, number>();
  for (let offset = 0; offset < data.length; offset += 4) {
    if (data[offset + 3] === 0) {
      continue;
    }
    const rgb = rgbAt(data, offset);
    counts.set(rgb, (counts.get(rgb) ?? 0) + 1);
  }
  const result = new Map<string, number>();
  for (const [rgb, count] of counts) {
    result.set(hex(rgb), count);
  }
  return result;
}

interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function edgeOf(
  bounds: Bounds | undefined,
  width: number,
  height: number
): ImageEdge | undefined {
  if (bounds === undefined) {
    return undefined;
  }
  const bands: [ImageEdge, boolean][] = [
    ["top edge", bounds.bottom < height / 4],
    ["bottom edge", bounds.top >= (height * 3) / 4],
    ["left edge", bounds.right < width / 4],
    ["right edge", bounds.left >= (width * 3) / 4],
  ];
  return bands.find(([, inside]) => inside)?.[0] ?? "interior";
}

/** The edge pixel closest to the middle: a partial pixel, else a visible one
 * beside a clear one. */
export function edgePixel({ alpha, width, height }: AlphaStats) {
  let nearest: { x: number; y: number; distance: number } | undefined;
  const scan = (isEdge: (index: number, x: number) => boolean) => {
    for (const [index, value] of alpha.entries()) {
      const x = index % width;
      if (value === 0 || !isEdge(index, x)) {
        continue;
      }
      const y = Math.floor(index / width);
      const distance = Math.hypot(x - width / 2, y - height / 2);
      if (nearest === undefined || distance < nearest.distance) {
        nearest = { x, y, distance };
      }
    }
  };
  scan((index) => alpha[index] !== 255);
  if (nearest === undefined) {
    scan(
      (index, x) =>
        (x > 0 && alpha[index - 1] === 0) ||
        (x < width - 1 && alpha[index + 1] === 0) ||
        alpha[index - width] === 0 ||
        alpha[index + width] === 0
    );
  }
  return nearest && { x: nearest.x, y: nearest.y };
}

/** Alpha from here up looks solid, and down to the lower bound looks clear. */
const solidAlpha = 250;
const clearAlpha = 5;

export function alphaStats({
  width,
  height,
  data,
}: StraightPixels | ImageData): AlphaStats {
  const histogram = Array.from({ length: 16 }, () => 0);
  const alpha = new Uint8Array(width * height);
  const partialBounds = { left: width, top: height, right: -1, bottom: -1 };
  let opaque = 0;
  let partial = 0;
  let soft = 0;
  let nearlySolid = 0;
  let low = 255;
  let high = 0;
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    const a = data[offset + 3] ?? 0;
    alpha[index] = a;
    if (a === 0) {
      continue;
    }
    const band = Math.floor(a / 16);
    histogram[band] = (histogram[band] ?? 0) + 1;
    if (a === 255) {
      opaque += 1;
    } else {
      partial += 1;
      if (a > clearAlpha && a < solidAlpha) {
        soft += 1;
      }
      nearlySolid += a >= solidAlpha ? 1 : 0;
      low = Math.min(low, a);
      high = Math.max(high, a);
      const x = index % width;
      const y = Math.floor(index / width);
      partialBounds.left = Math.min(partialBounds.left, x);
      partialBounds.right = Math.max(partialBounds.right, x);
      partialBounds.top = Math.min(partialBounds.top, y);
      partialBounds.bottom = y;
    }
  }
  return {
    width,
    height,
    opaque,
    partial,
    soft,
    nearlySolid,
    transparent: width * height - opaque - partial,
    histogram,
    partialRange: partial > 0 ? [low, high] : undefined,
    partialEdge: edgeOf(partial > 0 ? partialBounds : undefined, width, height),
    alpha,
  };
}

/** Counts derived from a decoded PNG for inspector facts; the saved pixels
 * themselves are always read and written by the core. */
export function pixelStats(pixels: StraightPixels): PixelStats {
  let colors: Map<string, number> | undefined;
  return {
    ...alphaStats(pixels),
    get colors() {
      colors ??= countColors(pixels.data);
      return colors;
    },
    pixels,
  };
}

/** Size of the area that holds every visible pixel. */
export function visibleSize({ alpha, width, height }: AlphaStats) {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let index = 0; index < alpha.length; index += 1) {
    if (alpha[index] !== 0) {
      const x = index % width;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, Math.floor(index / width));
      bottom = Math.floor(index / width);
    }
  }
  return right === -1
    ? undefined
    : { width: right - left + 1, height: bottom - top + 1 };
}

/** Whether a chroma-key sample still matches an opaque border pixel. */
export function matchesOpaqueBorder(
  { width, height, data }: StraightPixels,
  color: readonly [number, number, number],
  tolerance: number
) {
  const matches = (x: number, y: number) => {
    const offset = (y * width + x) * 4;
    return (
      data[offset + 3] === 255 &&
      color.every(
        (channel, index) =>
          Math.abs(data[offset + index] - channel) <= tolerance
      )
    );
  };
  for (let x = 0; x < width; x += 1) {
    if (matches(x, 0) || matches(x, height - 1)) {
      return true;
    }
  }
  for (let y = 1; y < height - 1; y += 1) {
    if (matches(0, y) || matches(width - 1, y)) {
      return true;
    }
  }
  return false;
}

/** Alpha differences between an image and its preview; null when their sizes
 * differ. `total` counts every byte that changes, the others only what looks
 * different. */
export function alphaChanges(before: AlphaStats, after: AlphaStats) {
  if (before.width !== after.width || before.height !== after.height) {
    return null;
  }
  const changes = { cleared: 0, solid: 0, restored: 0, total: 0 };
  for (const [index, from] of before.alpha.entries()) {
    const to = after.alpha[index];
    if (from === to) {
      continue;
    }
    changes.total += 1;
    if (to === 0) {
      changes.cleared += from > clearAlpha ? 1 : 0;
    } else if (from === 0) {
      changes.restored += 1;
    } else {
      changes.solid += from < solidAlpha ? 1 : 0;
    }
  }
  return changes;
}

/** Distinct visible colors outside a palette, without building detail rows. */
export function offPaletteCount(stats: PixelStats, palette: readonly string[]) {
  const { colors } = stats;
  const matched = new Set<string>();
  for (const entry of palette) {
    const color = entry.toLowerCase();
    if (colors.has(color)) {
      matched.add(color);
    }
  }
  return colors.size - matched.size;
}

/** Visible colors outside a palette, most frequent first. */
export function offPalette(stats: PixelStats, palette: readonly string[]) {
  const allowed = new Set(palette.map((color) => color.toLowerCase()));
  return [...stats.colors]
    .filter(([color]) => !allowed.has(color))
    .map(([color, pixels]) => ({ color, pixels }))
    .toSorted((a, b) => b.pixels - a.pixels);
}

/** Row-major indices of visible pixels whose color is outside a palette. */
export function offPalettePixels(
  stats: PixelStats,
  palette: readonly string[]
) {
  const allowed = new Set(palette.map((color) => color.toLowerCase()));
  const { data } = stats.pixels;
  const indices: number[] = [];
  for (let index = 0; index < stats.alpha.length; index += 1) {
    if (stats.alpha[index] !== 0 && !allowed.has(hexAt(data, index * 4))) {
      indices.push(index);
    }
  }
  return indices;
}

export interface ColorChange {
  from: string;
  to: string;
  pixels: number;
}

/** Visible pixels whose color differs between two same-size images, grouped
 * by color pair, most frequent first; null when the sizes differ. */
export function colorChanges(before: StraightPixels, after: StraightPixels) {
  if (before.width !== after.width || before.height !== after.height) {
    return null;
  }
  const pairs = new Map<string, ColorChange>();
  let affected = 0;
  let alphaChanged = 0;
  for (let offset = 0; offset < before.data.length; offset += 4) {
    const a = before.data[offset + 3] ?? 0;
    if (a !== (after.data[offset + 3] ?? 0)) {
      alphaChanged += 1;
    }
    if (a === 0) {
      continue;
    }
    const from = hexAt(before.data, offset);
    const to = hexAt(after.data, offset);
    if (from === to) {
      continue;
    }
    affected += 1;
    const key = `${from}${to}`;
    const pair = pairs.get(key);
    if (pair === undefined) {
      pairs.set(key, { from, to, pixels: 1 });
    } else {
      pair.pixels += 1;
    }
  }
  return {
    changes: [...pairs.values()].toSorted((a, b) => b.pixels - a.pixels),
    affected,
    alphaChanged,
  };
}

export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Visible pixels per color (lower-case `#rrggbb`) for the given colors:
 * all of them, and those inside `rect` (every pixel when rect is null). */
export function colorMatches(
  { width, height, data }: StraightPixels,
  colors: readonly string[],
  rect: PixelRect | null
) {
  const counts = new Map(
    colors.map((color) => [color.toLowerCase(), { all: 0, inside: 0 }])
  );
  if (counts.size === 0) {
    return counts;
  }
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      if ((data[offset + 3] ?? 0) === 0) {
        continue;
      }
      const count = counts.get(hexAt(data, offset));
      if (count === undefined) {
        continue;
      }
      count.all += 1;
      if (
        rect === null ||
        (x >= rect.x &&
          y >= rect.y &&
          x < rect.x + rect.width &&
          y < rect.y + rect.height)
      ) {
        count.inside += 1;
      }
    }
  }
  return counts;
}
