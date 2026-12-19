// Tile model and Canvas 2D renderer for PixelDisintegrate.
// Everything is in source pixels; the renderer multiplies by the integer
// display scale, so tiles always land on the pixel grid.

export type DisintegrateOrigin =
  | "left"
  | "right"
  | "top"
  | "bottom"
  | "center"
  | "random";

interface Tile {
  sx: number;
  sy: number;
  size: number;
  /** Start of this tile's flight within the 0–1 progress. */
  delay: number;
  driftX: number;
  fall: number;
  /** Final size multiplier (random per tile, as in the reference). */
  shrink: number;
}

export interface TileModel {
  image: HTMLImageElement;
  width: number;
  height: number;
  /** Extra canvas room around the image for flying tiles, in source px. */
  pad: { top: number; side: number; bottom: number };
  tiles: Tile[];
}

interface BuildOptions {
  tileSize: number;
  amount: number;
  origin: DisintegrateOrigin;
  distance: number;
  seed: number;
}

/** Share of the progress spent staggering tile starts. */
const MAX_DELAY = 0.45;

/** Small deterministic generator (sine hash), so a seed gives the same tiles. */
function seededRandom(seed: number) {
  let counter = seed * 1013;
  return () => {
    counter += 1;
    const value = Math.sin(counter * 12.9898 + seed * 78.233) * 43_758.5453;
    return value - Math.floor(value);
  };
}

/** 0 far from the origin, 1 at the origin edge. */
function proximity(
  origin: DisintegrateOrigin,
  u: number,
  v: number,
  random: () => number
) {
  if (origin === "random") {
    return random();
  }
  const byOrigin: Record<Exclude<DisintegrateOrigin, "random">, number> = {
    bottom: v,
    center: 1 - Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2),
    left: 1 - u,
    right: u,
    top: 1 - v,
  };
  return byOrigin[origin];
}

function outwardSign(origin: DisintegrateOrigin, u: number) {
  if (origin === "left") {
    return -1;
  }
  if (origin === "right") {
    return 1;
  }
  return u < 0.5 ? -1 : 1;
}

function readAlpha(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return null;
  }
  ctx.drawImage(image, 0, 0);
  try {
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  } catch {
    // Cross-origin image without CORS: treat every tile as opaque.
    return null;
  }
}

function isTileVisible(
  data: Uint8ClampedArray | null,
  width: number,
  height: number,
  sx: number,
  sy: number,
  size: number
) {
  if (!data) {
    return true;
  }
  for (let y = sy; y < Math.min(height, sy + size); y += 1) {
    for (let x = sx; x < Math.min(width, sx + size); x += 1) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) > 0) {
        return true;
      }
    }
  }
  return false;
}

export function buildTiles(
  image: HTMLImageElement,
  { tileSize, amount, origin, distance, seed }: BuildOptions
): TileModel {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const random = seededRandom(seed);
  const data = readAlpha(image);
  const candidates: { tile: Omit<Tile, "delay">; score: number }[] = [];
  const fallMax = Math.max(1, Math.round(height * distance));
  const driftMax = Math.max(1, Math.round(width * 0.3));

  for (let sy = 0; sy < height; sy += tileSize) {
    for (let sx = 0; sx < width; sx += tileSize) {
      if (!isTileVisible(data, width, height, sx, sy, tileSize)) {
        continue;
      }
      const u = (sx + tileSize / 2) / width;
      const v = (sy + tileSize / 2) / height;
      const near = proximity(origin, u, v, random);
      candidates.push({
        score: near * 0.75 + random() * 0.25,
        tile: {
          driftX: outwardSign(origin, u) * driftMax * (0.15 + random() * 0.85),
          fall: fallMax * (0.55 + random() * 0.45),
          shrink: 0.5 + random() * 0.75,
          size: tileSize,
          sx,
          sy,
        },
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const count = Math.round(
    candidates.length * Math.min(1, Math.max(0, amount))
  );
  const chosen = candidates.slice(0, count);
  const tiles = chosen.map(({ tile }, index) => ({
    ...tile,
    // Highest score leaves first; a little jitter keeps rows from marching.
    delay: Math.min(
      MAX_DELAY,
      (index / Math.max(1, count)) * MAX_DELAY * 0.85 +
        random() * MAX_DELAY * 0.15
    ),
  }));

  return {
    height,
    image,
    pad: { bottom: fallMax + tileSize, side: driftMax + tileSize, top: 0 },
    tiles,
    width,
  };
}

function local(progress: number, delay: number) {
  return Math.min(1, Math.max(0, (progress - delay) / (1 - MAX_DELAY)));
}

/** Alpha in four steps so fading tiles stay flat-coloured. */
function steppedAlpha(t: number) {
  if (t < 0.5) {
    return 1;
  }
  return Math.max(0, Math.ceil((1 - t) * 2 * 4) / 4);
}

export function drawFrame(
  canvas: HTMLCanvasElement,
  model: TileModel,
  scale: number,
  progress: number
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return;
  }
  const { image, pad, tiles, width, height } = model;
  const ox = pad.side * scale;
  const oy = pad.top * scale;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 1;
  ctx.drawImage(
    image,
    0,
    0,
    width,
    height,
    ox,
    oy,
    width * scale,
    height * scale
  );
  if (progress <= 0) {
    return;
  }

  for (const tile of tiles) {
    if (progress > tile.delay) {
      ctx.clearRect(
        ox + tile.sx * scale,
        oy + tile.sy * scale,
        tile.size * scale,
        tile.size * scale
      );
    }
  }

  for (const tile of tiles) {
    const t = local(progress, tile.delay);
    if (t <= 0) {
      continue;
    }
    const alpha = steppedAlpha(t);
    if (alpha <= 0) {
      continue;
    }
    const size = Math.max(
      1,
      Math.round(tile.size * (1 + (tile.shrink - 1) * t))
    );
    // Drift is linear, the fall accelerates (gravity).
    const x = Math.round(tile.sx + tile.driftX * t);
    const y = Math.round(tile.sy + tile.fall * t * t);
    ctx.globalAlpha = alpha;
    ctx.drawImage(
      image,
      tile.sx,
      tile.sy,
      tile.size,
      tile.size,
      ox + x * scale,
      oy + y * scale,
      size * scale,
      size * scale
    );
  }
  ctx.globalAlpha = 1;
}
