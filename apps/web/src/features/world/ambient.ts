import { disc, noise } from "./draw";
import type { View } from "./draw";
import type { Picture } from "./images";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

const GRID = 8;

/** Finds water on the map, so ripples only ever run on it. */
export function findWater(terrain: Picture): Point[] {
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(terrain.width / GRID);
  canvas.height = Math.floor(terrain.height / GRID);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    return [];
  }
  context.imageSmoothingEnabled = false;
  context.drawImage(terrain, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const isWater = (column: number, row: number) => {
    const i = (row * canvas.width + column) * 4;
    const r = data[i] ?? 0;
    return (
      (data[i + 3] ?? 0) > 0 &&
      (data[i + 2] ?? 0) > r + 45 &&
      (data[i + 1] ?? 0) > r + 25
    );
  };
  const water: Point[] = [];
  for (let row = 0; row < canvas.height; row += 1) {
    for (let column = 1; column < canvas.width - 1; column += 1) {
      const isInside =
        isWater(column - 1, row) &&
        isWater(column, row) &&
        isWater(column + 1, row);
      if (isInside && noise(column, row) < 0.3) {
        water.push([column * GRID, row * GRID]);
      }
    }
  }
  return water;
}

export function drawWater(
  context: Context,
  water: Point[],
  view: View,
  front: number,
  time: number
) {
  for (const [index, [x, y]] of water.entries()) {
    const top = y - view.y;
    if (top < 0 || top > view.height || y > front - 130) {
      continue;
    }
    const beat = (time / 1700 + noise(index, 4) * 3) % 3;
    if (beat > 1) {
      continue;
    }
    const width = Math.round(Math.sin(beat * Math.PI) * 9);
    context.fillStyle = beat < 0.5 ? "#7fd3dc" : "#4fb0c2";
    context.fillRect(
      Math.round(x - view.x - width / 2 + beat * 5),
      top + 3,
      width,
      1
    );
  }
}

/** Slow shadows of clouds that pass over the whole map. */
export function drawClouds(contexts: Context[], view: View, time: number) {
  for (let index = 0; index < 13; index += 1) {
    const y = index * 490 + 180 - view.y;
    if (y < -90 || y > view.height + 90) {
      continue;
    }
    const x = ((time / 90 + noise(index, 31) * 1100) % 1100) - 230 - view.x;
    for (const context of contexts) {
      context.globalCompositeOperation = "source-atop";
      context.fillStyle = "rgba(18, 28, 48, 0.13)";
      context.beginPath();
      for (const [dx, dy, radius] of [
        [0, 0, 40],
        [48, -14, 54],
        [102, 2, 44],
        [54, 20, 38],
      ] as const) {
        for (let row = -radius; row <= radius; row += 4) {
          const half =
            Math.round(Math.sqrt(radius * radius - row * row) / 4) * 4;
          context.rect(
            Math.round(x) + dx - half,
            Math.round(y) + dy + Math.round(row * 0.6),
            half * 2,
            3
          );
        }
      }
      context.fill();
      context.globalCompositeOperation = "source-over";
    }
  }
}

/** Smoke from the chimneys, and embers from the forge. */
export function drawSmoke(
  context: Context,
  chimneys: Point[],
  view: View,
  front: number,
  time: number
) {
  for (const [source, [x, y]] of chimneys.entries()) {
    if (y > front - 150 || y - view.y < -20 || y - view.y > view.height + 80) {
      continue;
    }
    for (let puff = 0; puff < 6; puff += 1) {
      const age = (time / 3200 + puff / 6 + source * 0.37) % 1;
      context.fillStyle = `rgba(226, 222, 214, ${age < 0.5 ? 0.5 : 0.28})`;
      disc(
        context,
        x - view.x + Math.sin(age * 5 + puff) * 4 + age * 14,
        y - view.y - age * 46,
        2 + age * 6
      );
    }
  }
}

const WINGS = ["#ffbe3e", "#f4f0e4", "#e98ab0", "#8fd0f0"];

export function drawButterflies(
  context: Context,
  view: View,
  front: number,
  width: number,
  time: number
) {
  for (let index = 0; index < 64; index += 1) {
    const homeY = 120 + index * 98;
    if (homeY > front - 170 || Math.abs(homeY - view.y - 150) > 320) {
      continue;
    }
    const t = time / 1000 + index * 7;
    const x = noise(index, 12) * width + Math.sin(t * 0.7) * 34;
    const y = homeY + Math.sin(t * 1.1) * 16 + Math.sin(t * 5) * 2;
    const left = Math.round(x - view.x);
    const top = Math.round(y - view.y);
    const open = Math.floor(time / 110 + index) % 2 === 0 ? 2 : 1;
    context.fillStyle = "rgba(20, 24, 30, 0.25)";
    context.fillRect(left - 1, top + 12, 3, 1);
    context.fillStyle = WINGS[index % WINGS.length] ?? "#fff";
    context.fillRect(left - open, top - 1, open, 2);
    context.fillRect(left + 1, top - 1, open, 2);
    context.fillStyle = "#15161d";
    context.fillRect(left, top - 1, 1, 3);
  }
}

const AIR: Partial<
  Record<
    string,
    { colours: string[]; x: number; y: number; w: number; h: number; n: number }
  >
> = {
  meadow: {
    colours: ["#c6de78", "#8cb24c", "#fff6e0"],
    x: 30,
    y: 11,
    w: 2,
    h: 1,
    n: 20,
  },
  lane: { colours: ["#ffbe3e", "#ffe9a8"], x: 3, y: -9, w: 1, h: 1, n: 26 },
  canyon: {
    colours: ["#d1b72f", "#b4672f", "#a4442d"],
    x: -22,
    y: 20,
    w: 3,
    h: 2,
    n: 56,
  },
  cartridge: {
    colours: ["#fcfcfc", "#f8b800"],
    x: 0,
    y: -10,
    w: 3,
    h: 3,
    n: 26,
  },
  handheld: {
    colours: ["#0f380f", "#306230"],
    x: 10,
    y: 14,
    w: 2,
    h: 2,
    n: 30,
  },
  console: {
    colours: ["#ff004d", "#29adff", "#ffec27", "#00e436"],
    x: 0,
    y: 34,
    w: 3,
    h: 3,
    n: 60,
  },
  snow: {
    colours: ["#ffffff", "#ffffff", "#c6d8ea"],
    x: -16,
    y: 34,
    w: 2,
    h: 2,
    n: 110,
  },
  ember: {
    colours: ["#ff9a3c", "#ffc04a", "#e0501f"],
    x: 5,
    y: -20,
    w: 2,
    h: 2,
    n: 54,
  },
  sands: { colours: ["#fdf1cf", "#eacb86"], x: 60, y: 6, w: 4, h: 1, n: 44 },
  cavern: { colours: ["#8fe8f0", "#f0a8ff"], x: 3, y: -4, w: 2, h: 2, n: 60 },
  garden: { colours: ["#ffd9e2", "#d5e98c"], x: 14, y: 12, w: 2, h: 1, n: 30 },
  court: {
    colours: ["#e0702f", "#efa03a", "#c2452d"],
    x: -26,
    y: 24,
    w: 3,
    h: 2,
    n: 46,
  },
  marsh: {
    colours: ["#b8f0ec", "#5ad0c4", "#f9c4ff"],
    x: 4,
    y: -5,
    w: 2,
    h: 2,
    n: 60,
  },
  night: { colours: ["#c3aeff", "#fff0a0"], x: 2, y: -7, w: 1, h: 1, n: 50 },
  dawn: { colours: ["#fff3e0", "#f7a8c4"], x: 26, y: 13, w: 3, h: 1, n: 46 },
};

const wrap = (value: number, size: number) => ((value % size) + size) % size;

/** Snow, leaves, sparks or fireflies, whichever the region calls for. */
export function drawAir(
  context: Context,
  region: string,
  amount: number,
  view: View,
  time: number
) {
  const air = AIR[region];
  if (!air) {
    return;
  }
  const { colours, x, y, w, h, n } = air;
  for (let index = 0; index < n * amount; index += 1) {
    const pace = 0.5 + noise(index, 41);
    const t = (time / 1000) * pace;
    const sway = Math.sin(t * 2 + index) * 8;
    if (
      (region === "marsh" || region === "cavern") &&
      Math.sin(time / 400 + index * 3) < 0
    ) {
      continue;
    }
    context.fillStyle = colours[index % colours.length] ?? "#fff";
    context.fillRect(
      Math.round(
        wrap(noise(index, 42) * 900 + x * t + sway - view.x, view.width)
      ),
      Math.round(wrap(noise(index, 43) * 700 + y * t - view.y, view.height)),
      w,
      h
    );
  }
}
