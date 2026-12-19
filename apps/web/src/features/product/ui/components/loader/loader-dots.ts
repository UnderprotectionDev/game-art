// Logo-to-dots helpers for the loader: sample the opaque pixels of a logo,
// scatter them with a seeded random, and draw them gathered by `progress`.

export interface LogoDots {
  /** Canvas size in CSS pixels (logo plus scatter margin). */
  width: number;
  height: number;
  /** Dot edge in CSS pixels. */
  size: number;
  /** Per dot: target x, target y, start x, start y, delay (0..1). */
  geometry: Float32Array;
  colors: string[];
}

const FIELDS = 5;
const MAX_SIDE = 96;
const SPREAD = 0.55;

/** Park–Miller generator: the same scatter on every replay. */
function seeded(seed: number) {
  const modulus = 2_147_483_647;
  let state = (Math.abs(Math.floor(seed)) % (modulus - 1)) + 1;
  return () => {
    state = (state * 16_807) % modulus;
    return (state - 1) / (modulus - 1);
  };
}

async function loadImage(src: string) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = src;
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  }
}

export async function sampleLogo(
  src: string,
  pitch: number
): Promise<LogoDots | null> {
  const image = await loadImage(src);
  if (!image || image.naturalWidth === 0) {
    return null;
  }
  const shrink = Math.max(
    1,
    Math.ceil(Math.max(image.naturalWidth, image.naturalHeight) / MAX_SIDE)
  );
  const columns = Math.ceil(image.naturalWidth / shrink);
  const rows = Math.ceil(image.naturalHeight / shrink);
  const canvas = document.createElement("canvas");
  canvas.width = columns;
  canvas.height = rows;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0, columns, rows);
  let data: Uint8ClampedArray;
  try {
    ({ data } = ctx.getImageData(0, 0, columns, rows));
  } catch {
    return null;
  }

  const marginX = Math.round((columns * pitch) / 2);
  const marginY = Math.round((rows * pitch) / 2);
  const width = columns * pitch + marginX * 2;
  const height = rows * pitch + marginY * 2;
  const random = seeded(columns * 7919 + rows);
  const groups = new Map<string, number[]>();
  let count = 0;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      const offset = (y * columns + x) * 4;
      if ((data[offset + 3] ?? 0) < 128) {
        continue;
      }
      const color = `rgb(${data[offset] ?? 0} ${data[offset + 1] ?? 0} ${data[offset + 2] ?? 0})`;
      let group = groups.get(color);
      if (!group) {
        group = [];
        groups.set(color, group);
      }
      group.push(
        marginX + x * pitch,
        marginY + y * pitch,
        Math.floor(random() * (width - pitch)),
        Math.floor(random() * (height - pitch)),
        random()
      );
      count += 1;
    }
  }
  const geometry = new Float32Array(count * FIELDS);
  const colors: string[] = [];
  let offset = 0;
  for (const [color, group] of [...groups].toSorted(([a], [b]) =>
    a.localeCompare(b)
  )) {
    geometry.set(group, offset);
    for (let index = 0; index < group.length; index += FIELDS) {
      colors.push(color);
    }
    offset += group.length;
  }
  return {
    width,
    height,
    size: pitch >= 3 ? pitch - 1 : pitch,
    geometry,
    colors,
  };
}

/** Draw the dots gathered by `progress` (0 scattered, 1 assembled). */
export function drawDots(
  canvas: HTMLCanvasElement,
  dots: LogoDots,
  progress: number,
  color?: string
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return;
  }
  const ratio = canvas.width / dots.width;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, dots.width, dots.height);
  let fill = "";
  const count = dots.colors.length;
  for (let index = 0; index < count; index += 1) {
    const base = index * FIELDS;
    const targetX = dots.geometry[base] ?? 0;
    const targetY = dots.geometry[base + 1] ?? 0;
    const startX = dots.geometry[base + 2] ?? 0;
    const startY = dots.geometry[base + 3] ?? 0;
    const delay = (dots.geometry[base + 4] ?? 0) * SPREAD;
    const local = Math.min(1, Math.max(0, (progress - delay) / (1 - SPREAD)));
    const eased = 1 - (1 - local) ** 3;
    const next = color ?? dots.colors[index] ?? "#fff";
    if (next !== fill) {
      fill = next;
      ctx.fillStyle = fill;
    }
    // Whole CSS pixels keep every dot crisp while it travels.
    ctx.fillRect(
      Math.round(startX + (targetX - startX) * eased),
      Math.round(startY + (targetY - startY) * eased),
      dots.size,
      dots.size
    );
  }
}
