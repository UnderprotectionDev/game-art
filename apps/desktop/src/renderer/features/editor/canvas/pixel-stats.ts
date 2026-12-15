import type { StraightPixels } from "./pick-color";

/** Where a group of pixels sits, for copy like "top edge". */
type ImageEdge =
  | "top edge"
  | "bottom edge"
  | "left edge"
  | "right edge"
  | "interior";

export interface PixelStats {
  width: number;
  height: number;
  opaque: number;
  partial: number;
  transparent: number;
  /** Visible-pixel counts per alpha band of 16 (0–15, 16–31, …, 240–255). */
  histogram: number[];
  /** Lowest and highest partial alpha, when any pixel is partial. */
  partialRange?: readonly [number, number];
  partialEdge?: ImageEdge;
  /** Visible (alpha > 0) pixel count per lower-case `#rrggbb` color. */
  colors: ReadonlyMap<string, number>;
  /** Fully opaque pixel count per color. */
  opaqueColors: ReadonlyMap<string, number>;
  /** Straight alpha per pixel, row-major. */
  alpha: Uint8Array;
  /** The decoded straight RGBA the counts were read from. */
  pixels: StraightPixels;
}

function hexAt(data: Uint8ClampedArray, offset: number) {
  return `#${[data[offset], data[offset + 1], data[offset + 2]]
    .map((channel) => (channel ?? 0).toString(16).padStart(2, "0"))
    .join("")}`;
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

/** Grows the partial-alpha bounding box without keeping every point. */
function include(bounds: Bounds | undefined, x: number, y: number): Bounds {
  return bounds === undefined
    ? { left: x, top: y, right: x, bottom: y }
    : {
        left: Math.min(bounds.left, x),
        top: Math.min(bounds.top, y),
        right: Math.max(bounds.right, x),
        bottom: Math.max(bounds.bottom, y),
      };
}

function bump(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

/** Counts derived from a decoded PNG for inspector facts; the saved pixels
 * themselves are always read and written by the core. */
export function pixelStats(pixels: StraightPixels): PixelStats {
  const { width, height, data } = pixels;
  const histogram = Array.from({ length: 16 }, () => 0);
  const colors = new Map<string, number>();
  const opaqueColors = new Map<string, number>();
  const alpha = new Uint8Array(width * height);
  let partialBounds: Bounds | undefined;
  let opaque = 0;
  let partial = 0;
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
    const hex = hexAt(data, offset);
    bump(colors, hex);
    if (a === 255) {
      opaque += 1;
      bump(opaqueColors, hex);
    } else {
      partial += 1;
      low = Math.min(low, a);
      high = Math.max(high, a);
      partialBounds = include(
        partialBounds,
        index % width,
        Math.floor(index / width)
      );
    }
  }
  return {
    width,
    height,
    opaque,
    partial,
    transparent: width * height - opaque - partial,
    histogram,
    partialRange: partial > 0 ? [low, high] : undefined,
    partialEdge: edgeOf(partialBounds, width, height),
    colors,
    opaqueColors,
    alpha,
    pixels,
  };
}

/** Pixels a threshold would clear: visible but below the cutoff. */
export function clearedBelow(stats: PixelStats, cutoff: number) {
  let count = 0;
  let low = 255;
  let high = 0;
  for (const a of stats.alpha) {
    if (a !== 0 && a < cutoff) {
      count += 1;
      low = Math.min(low, a);
      high = Math.max(high, a);
    }
  }
  return {
    count,
    range: count > 0 ? ([low, high] as const) : undefined,
  };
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
