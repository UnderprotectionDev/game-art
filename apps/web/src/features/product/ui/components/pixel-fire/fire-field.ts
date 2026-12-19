// Cell field for PixelFire: a time-continuous noise silhouette (peaks that
// rise and fall, loose single-cell sparks) quantized to a palette, written
// straight into ImageData (one pixel per cell).

export type Rgba = [number, number, number, number];

function hash3(x: number, y: number, z: number) {
  const value = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43_758.545;
  return value - Math.floor(value);
}

function fade(t: number) {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

/** Smooth value noise in 0..1. */
function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const u = fade(x - xi);
  const v = fade(y - yi);
  const w = fade(z - zi);
  const x00 = lerp(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u);
  const x10 = lerp(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u);
  const x01 = lerp(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u);
  const x11 = lerp(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w);
}

/** Parses CSS colors into RGBA bytes (client only). */
export function parsePalette(colors: string[]): Rgba[] {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return [];
  }
  return colors.map((color) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 0] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a];
  });
}

/**
 * Fills `out` (cols x rows) for time `t`. `palette` runs hot (base) to cool
 * (tips). `height` is the typical flame height as a share of the rows.
 */
export function renderFire(
  out: ImageData,
  t: number,
  palette: Rgba[],
  height: number
) {
  const { width: cols, height: rows, data } = out;
  data.fill(0);
  const count = palette.length;
  if (count === 0) {
    return;
  }
  const coolest = palette[count - 1] ?? [0, 0, 0, 0];
  const sparkTick = Math.floor(t * 6);
  for (let col = 0; col < cols; col += 1) {
    // Column silhouette: two octaves of slow noise, squared for sharp peaks.
    const broad = noise3(col * 0.035, 0, t * 0.5);
    const fine = noise3(col * 0.11, 7.3, t * 0.9);
    const peak = (broad * 0.75 + fine * 0.25) ** 2;
    const top = (0.12 + peak * 1.35) * height;
    for (let fromBottom = 0; fromBottom < rows; fromBottom += 1) {
      const y = fromBottom / rows;
      const detail =
        noise3(col * 0.16, fromBottom * 0.16 - t * 2.4, t * 0.6) - 0.5;
      const value = top - y + detail * 0.2;
      let color: Rgba | undefined;
      if (value > 0) {
        const depth = Math.min(1, value / Math.max(0.05, top));
        color = palette[Math.min(count - 1, Math.floor((1 - depth) * count))];
      } else if (value > -0.18 && hash3(col, fromBottom, sparkTick) > 0.988) {
        color = coolest;
      }
      if (color) {
        const i = ((rows - 1 - fromBottom) * cols + col) * 4;
        const [r, g, b, a] = color;
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = a;
      }
    }
  }
}
