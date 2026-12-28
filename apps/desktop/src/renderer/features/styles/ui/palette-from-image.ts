export interface PaletteSeed {
  name: string;
  colors: string[];
}

export const MAX_SEED_COLORS = 32;

type Rgb = [red: number, green: number, blue: number];

function rgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [
    Math.floor(value / 65_536),
    Math.floor(value / 256) % 256,
    value % 256,
  ];
}

/** The most used colours that stand for all the others within `distance`, or
 * null when that takes more than a palette holds. */
function representatives(colors: Rgb[], distance: number) {
  const kept: Rgb[] = [];
  const limit = distance * distance;
  for (const color of colors) {
    const covered = kept.some(
      (other) =>
        (color[0] - other[0]) ** 2 +
          (color[1] - other[1]) ** 2 +
          (color[2] - other[2]) ** 2 <=
        limit
    );
    if (!covered) {
      if (kept.length === MAX_SEED_COLORS) {
        return null;
      }
      kept.push(color);
    }
  }
  return kept;
}

const maxSamples = 65_536;

/** Visible colours of a large image, counted on an even grid of its pixels. */
export function sampledColors({
  width,
  height,
  data,
}: {
  width: number;
  height: number;
  data: ArrayLike<number>;
}) {
  const step = Math.max(1, Math.ceil(Math.sqrt((width * height) / maxSamples)));
  const used = new Map<string, number>();
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const offset = (y * width + x) * 4;
      if ((data[offset + 3] ?? 0) >= 128) {
        const value =
          (data[offset] ?? 0) * 65_536 +
          (data[offset + 1] ?? 0) * 256 +
          (data[offset + 2] ?? 0);
        const hex = `#${value.toString(16).padStart(6, "0")}`;
        used.set(hex, (used.get(hex) ?? 0) + 1);
      }
    }
  }
  return used;
}

/** A starting palette for the colours of an image, most used first. Pixel art
 * keeps its exact colours; close shades of a richer image are merged. */
export function paletteColors(used: ReadonlyMap<string, number>) {
  const ranked = [...used]
    .toSorted(([, first], [, second]) => second - first)
    .map(([hex]) => rgb(hex));
  let distance = 0;
  let kept = representatives(ranked, distance);
  while (kept === null) {
    distance += 12;
    kept = representatives(ranked, distance);
  }
  return kept.map((color) =>
    `#${color.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`.toUpperCase()
  );
}
