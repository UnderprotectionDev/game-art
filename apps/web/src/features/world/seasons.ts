import { drawButterflies } from "./ambient";
import { disc, noise } from "./draw";
import type { View } from "./draw";
import { palettes } from "./palettes";
import type { PaletteId } from "./palettes";
import type { Point } from "./route";
import { RAIN } from "./village";

type Context = CanvasRenderingContext2D;

const wrap = (value: number, size: number) => ((value % size) + size) % size;
const css = (colour: number | undefined) =>
  `#${(colour ?? 0).toString(16).padStart(6, "0")}`;

/** A place that stays put on the map while the camera moves on. */
const spread = (index: number, turn: number, view: View): Point => [
  wrap(noise(index, turn + 3) * 900 - view.x, view.width),
  wrap(noise(index + 7, turn) * 700 - view.y, view.height),
];

/** Leaves or petals that come down, lie for a moment and are gone. */
function drawFalling(
  context: Context,
  view: View,
  time: number,
  colours: string[],
  { count, pace, wide }: { count: number; pace: number; wide: number }
) {
  for (let index = 0; index < count; index += 1) {
    const turn = time / (pace * (0.8 + noise(index, 5) * 0.6)) + index * 0.37;
    const age = turn % 1;
    const [x, y] = spread(index, Math.floor(turn) % 97, view);
    const fall = Math.min(1, age / 0.8);
    const high = (1 - fall) * (90 + noise(index, 9) * 70);
    const swing = Math.sin(fall * 15 + index) * 9 * (1 - fall * 0.6);
    const left = Math.round(x + swing - (1 - fall) * 46);
    const top = Math.round(y - high);
    if (fall < 1) {
      context.fillStyle = "rgba(20, 22, 50, 0.2)";
      context.fillRect(
        Math.round(x - (1 - fall) * 46),
        Math.round(y) + 1,
        3,
        1
      );
    }
    context.fillStyle = colours[index % colours.length] ?? "#fff";
    // It tumbles: flat, on edge, and flat again.
    const pose = fall === 1 ? 0 : Math.floor(fall * 16 + index) % 4;
    if (index % 3 === 0 && pose % 2 === 0) {
      // The near ones are a leaf with a notch, not a speck.
      context.fillRect(left - 1, top, wide + 2, 2);
      context.fillRect(left, top - 1, wide, 4);
      continue;
    }
    if (pose === 0) {
      context.fillRect(left, top, wide, 2);
    } else if (pose === 2) {
      context.fillRect(left, top - 1, 2, wide);
    } else {
      context.fillRect(left, top, 2, 1);
      context.fillRect(left + (pose === 1 ? 1 : -1), top + 1, 2, 1);
    }
  }
}

function drawSnow(context: Context, view: View, time: number) {
  for (let index = 0; index < 190; index += 1) {
    const near = index % 3;
    const t = time / 1000;
    const drift = Math.sin(t * 0.9 + index) * (5 + near * 3);
    const x = noise(index, 21) * 900 - (9 + near * 9) * t + drift - view.x;
    const y = noise(index, 22) * 700 + (17 + near * 13) * t - view.y;
    const size = near === 2 ? 3 : near + 1;
    const left = Math.round(wrap(x, view.width));
    const top = Math.round(wrap(y, view.height));
    context.fillStyle = near === 0 ? "#b8d2f0" : "#ffffff";
    if (size === 3) {
      context.fillRect(left, top + 1, 3, 1);
      context.fillRect(left + 1, top, 1, 3);
    } else {
      context.fillRect(left, top, size, size);
    }
  }
}

/** One ring on the water that grows in dots and breaks up. */
function drawRing(context: Context, [x, y]: Point, half: number, age: number) {
  const reach = Math.max(2, half * age);
  const dots = Math.max(8, Math.round(reach * 3.4));
  for (let dot = 0; dot < dots; dot += 1) {
    if (age > 0.6 && dot % 3 === 0) {
      continue;
    }
    const angle = (dot / dots) * Math.PI * 2;
    context.fillRect(
      Math.round(x + Math.cos(angle) * reach),
      Math.round(y + Math.sin(angle) * reach * 0.42),
      1,
      1
    );
  }
}

/** Rings on the puddles, under everything that stands. */
function drawPuddles(context: Context, view: View, time: number) {
  for (const [index, [x, y, half]] of RAIN.entries()) {
    if (y < view.y - 20 || y > view.y + view.height + 20) {
      continue;
    }
    for (let ring = 0; ring < 2; ring += 1) {
      const turn = time / 1050 + index * 0.31 + ring * 0.5;
      const spot = noise(index, (Math.floor(turn) % 61) + ring * 9) - 0.5;
      context.fillStyle = turn % 1 < 0.5 ? "#f6fffa" : "#ccf0ec";
      const at: Point = [x + spot * half - view.x, y + 1 - view.y];
      drawRing(context, at, half * 0.62, turn % 1);
    }
  }
}

function drawRain(context: Context, view: View, time: number) {
  for (let index = 0; index < 170; index += 1) {
    const turn = time / (430 + noise(index, 31) * 160) + index * 0.61;
    const age = turn % 1;
    const [x, y] = spread(index, Math.floor(turn) % 89, view);
    if (age < 0.72) {
      const high = (1 - age / 0.72) * 190;
      const left = Math.round(x + high * 0.25);
      const top = Math.round(y - high);
      context.fillStyle = index % 3 === 0 ? "#eafcff" : "#a4d4e6";
      context.fillRect(left, top - 4, 1, 4);
      context.fillRect(left + 1, top - 8, 1, 4);
      continue;
    }
    // The drop bursts into a tiny crown.
    context.fillStyle = "#dcf6fa";
    const wide = age < 0.86 ? 1 : 3;
    context.fillRect(Math.round(x) - wide, Math.round(y) - 1, 1, 1);
    context.fillRect(Math.round(x) + wide, Math.round(y) - 1, 1, 1);
    context.fillRect(Math.round(x) - 1, Math.round(y), 3, 1);
  }
}

/** The wind carries sand in long gusts across the road. */
function drawSand(context: Context, view: View, time: number) {
  const gust = 0.6 + Math.sin(time / 1700) * 0.4;
  for (let index = 0; index < 96 * gust; index += 1) {
    const pace = 110 + noise(index, 41) * 130;
    const x = noise(index, 42) * 1100 + (time / 1000) * pace - view.x;
    const wave = Math.sin(time / 500 + index * 0.7) * 4;
    const y = noise(index, 43) * 700 + wave - view.y;
    const long = 4 + (index % 4) * 4;
    const left = Math.round(wrap(x, view.width + 40)) - 20;
    const top = Math.round(wrap(y, view.height));
    context.fillStyle = index % 3 === 0 ? "#fff8de" : "#d89c54";
    context.fillRect(left, top, long, 1);
    context.fillRect(left + 3, top + 1, Math.max(1, long - 6), 1);
  }
}

/** Fireflies blink over the lawn; each lights a few pixels around it. */
function drawFireflies(context: Context, view: View, time: number) {
  for (let index = 0; index < 52; index += 1) {
    const beat = Math.sin(time / (380 + noise(index, 51) * 300) + index * 2.3);
    if (beat < -0.35) {
      continue;
    }
    const t = time / 1000 + index * 5;
    const x = noise(index, 52) * 900 + Math.sin(t * 0.5) * 26 - view.x;
    const y = noise(index, 53) * 700 + Math.cos(t * 0.7) * 16 - view.y;
    const left = Math.round(wrap(x, view.width));
    const top = Math.round(wrap(y, view.height));
    if (beat > 0.25) {
      context.fillStyle = "rgba(214, 255, 112, 0.34)";
      context.fillRect(left - 2, top, 6, 2);
      context.fillRect(left, top - 2, 2, 6);
    }
    context.fillStyle = beat > 0.25 ? "#fbffc0" : "#c6f060";
    context.fillRect(left, top, 2, 2);
  }
}

/** Bees go from bloom to bloom, and seed floats in the late sun. */
function drawBees(context: Context, view: View, time: number) {
  const flights = 16;
  for (let index = 0; index < flights; index += 1) {
    const turn = time / 2600 + index * 0.43;
    const from = spread(index, Math.floor(turn) % 71, view);
    const goal = spread(index, (Math.floor(turn) + 1) % 71, view);
    // They keep to their patch and rest on the bloom before they go on.
    const way = Math.min(1, (turn % 1) / 0.6);
    const share = Math.min(1, 70 / Math.hypot(goal[0] - from[0], 70));
    const x = from[0] + (goal[0] - from[0]) * way * share;
    const y =
      from[1] + Math.sin(way * Math.PI) * -18 + Math.sin(time / 90) * 1.4;
    const left = Math.round(x);
    const top = Math.round(y);
    context.fillStyle = "#ffffff";
    context.fillRect(left + (Math.floor(time / 60 + index) % 2), top - 2, 2, 1);
    context.fillStyle = "#ffc638";
    context.fillRect(left, top - 1, 3, 2);
    context.fillStyle = "#1c1032";
    context.fillRect(left + 1, top - 1, 1, 2);
  }
}

/** Specks that float with the wind: seed, pollen, spray. */
function drawSpecks(
  context: Context,
  view: View,
  time: number,
  colours: string[],
  { count, x, y }: { count: number; x: number; y: number }
) {
  for (let index = 0; index < count; index += 1) {
    const t = (time / 1000) * (0.5 + noise(index, 81));
    const sway = Math.sin(t * 2 + index) * 9;
    const left = noise(index, 82) * 900 + x * t + sway - view.x;
    const top = noise(index, 83) * 700 + y * t - view.y;
    context.fillStyle = colours[index % colours.length] ?? "#fff";
    context.fillRect(
      Math.round(wrap(left, view.width)),
      Math.round(wrap(top, view.height)),
      index % 2 === 0 ? 2 : 1,
      1
    );
  }
}

const GULL_SHADE = "rgba(16, 40, 74, 0.26)";
const GULL_RIM = "#101634";
/** Right wing of a gull for every beat: left edge, height, width, depth. */
const WINGS: [number, number, number, number][][] = [
  [
    [2, -2, 3, 3],
    [5, -4, 3, 3],
    [8, -6, 3, 3],
    [11, -7, 2, 2],
  ],
  [
    [2, -1, 4, 3],
    [6, -2, 4, 3],
    [10, -1, 3, 2],
    [13, 0, 2, 2],
  ],
  [
    [2, 0, 3, 3],
    [5, 1, 3, 3],
    [8, 3, 2, 3],
    [10, 5, 2, 2],
  ],
];

/** Gulls cross the bay, with their shadows on the sand. */
function drawGulls(context: Context, view: View, time: number) {
  for (let index = 0; index < 4; index += 1) {
    const span = view.width + 260;
    const x = wrap(time / 24 + index * 211, span) - 130;
    const y =
      view.height * (0.16 + index * 0.2) - x * 0.12 + Math.sin(time / 900) * 6;
    const glides = Math.floor(time / 1600 + index) % 3 === 0;
    const pose = glides ? 1 : [0, 1, 2, 1][Math.floor(time / 130 + index) % 4];
    const left = Math.round(x);
    const top = Math.round(y);
    const wings = WINGS[pose ?? 1] ?? [];
    const paint = (dx: number, dy: number, coat: "shade" | "rim" | "gull") => {
      const flat = coat === "shade" ? GULL_SHADE : GULL_RIM;
      const [tone, under, tip, beak] =
        coat === "gull"
          ? ["#ffffff", "#8fa6cc", "#3c4a76", "#ff9e2c"]
          : [flat, flat, flat, flat];
      const centre = left + dx;
      for (const [part, [out, up, wide, deep]] of wings.entries()) {
        for (const edge of [centre + out - 1, centre - out - wide + 2]) {
          const high = top + dy + up;
          context.fillStyle = part === 3 ? tip : tone;
          context.fillRect(edge, high, wide, deep - 1);
          context.fillStyle = part === 3 ? tip : under;
          context.fillRect(edge, high + deep - 1, wide, 1);
        }
      }
      context.fillStyle = tone;
      context.fillRect(centre - 1, top + dy - 3, 3, 8);
      context.fillStyle = under;
      context.fillRect(centre - 1, top + dy + 5, 3, 1);
      context.fillStyle = beak;
      context.fillRect(centre, top + dy - 5, 1, 2);
    };
    paint(20, 74, "shade");
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      paint(dx, dy, "rim");
    }
    paint(0, 0, "gull");
  }
}

const step = (id: PaletteId, material: "tree" | "bush", steps: number[]) =>
  steps.map((at) => css(palettes[id].ramps[material][at]));
const MAPLE = [
  ...step("autumn", "tree", [3, 4, 5]),
  ...step("autumn", "bush", [3, 4]),
];
const BLOSSOM = step("cherry", "tree", [4, 5, 5, 6]);

type Sign = (context: Context, view: View, time: number) => void;

/** What lives in the air of every palette. */
const AIR: Partial<Record<PaletteId, Sign>> = {
  autumn: (context, view, time) => {
    const fall = { count: 64, pace: 5200, wide: 3 };
    drawFalling(context, view, time, MAPLE, fall);
  },
  cherry: (context, view, time) => {
    const fall = { count: 84, pace: 6400, wide: 2 };
    drawFalling(context, view, time, BLOSSOM, fall);
  },
  frost: drawSnow,
  rain: drawRain,
  dunes: drawSand,
  moon: drawFireflies,
  lagoon: (context, view, time) => {
    const spray = { count: 26, x: 26, y: -5 };
    drawSpecks(context, view, time, ["#ffffff", "#b8f4ec"], spray);
    drawGulls(context, view, time);
  },
  lavender: (context, view, time) => {
    const seed = { count: 54, x: 9, y: -7 };
    drawSpecks(context, view, time, ["#ffe89a", "#fff8d8", "#e4c2fc"], seed);
    drawBees(context, view, time);
  },
  farm: (context, view, time) => {
    const seed = { count: 34, x: 17, y: 6 };
    drawSpecks(context, view, time, ["#ffffff", "#fff6b0"], seed);
    drawButterflies(context, view, Infinity, 640, time);
  },
};

/** The living sign of a season, in front of the village. */
export function drawSeason(
  context: Context,
  id: PaletteId,
  view: View,
  time: number
) {
  AIR[id]?.(context, view, time);
}

/** The part of a season that lies on the ground. */
export function drawGroundSeason(
  context: Context,
  id: PaletteId,
  view: View,
  time: number
) {
  if (id === "rain") {
    drawPuddles(context, view, time);
  }
}

/** A light on the map, and the row its owner stands on. */
export type Lit = [x: number, y: number, base: number];

/** Middle of every lit window, from the corner of its shop. */
const WINDOWS: Partial<Record<string, Point[]>> = {
  "ink-shop": [
    [82, 41],
    [88, 100],
    [40, 50],
  ],
  "ink-shop-2": [
    [57, 41],
    [51, 100],
    [99, 50],
  ],
  "potion-shop": [
    [67, 48],
    [103, 95],
    [29, 93],
  ],
  "wand-shop": [
    [68, 38],
    [68, 62],
    [52, 126],
  ],
};

export function windowsOf(
  props: { kind: string; x: number; y: number; base: number }[]
) {
  return props.flatMap(({ kind, x, y, base }) =>
    (WINDOWS[kind] ?? []).map(([dx, dy]): Lit => [x + dx, y + dy, base])
  );
}

/** Light falls out of the windows onto the lawn at night. */
export function drawWindows(
  contexts: [back: Context, front: Context],
  lights: Lit[],
  view: View,
  time: number
) {
  for (const [layer, context] of contexts.entries()) {
    context.globalCompositeOperation = layer === 0 ? "lighter" : "source-atop";
    for (const [index, [x, y]] of lights.entries()) {
      const left = x - view.x;
      const top = y - view.y;
      const isOut =
        left < -80 ||
        top < -80 ||
        left > view.width + 80 ||
        top > view.height + 80;
      if (isOut) {
        continue;
      }
      const flicker = Math.sin(time / 260 + index * 2) * 2;
      for (const [radius, strength] of [
        [64, 0.1],
        [46, 0.11],
        [30, 0.11],
        [14, 0.13],
      ] as const) {
        const share = layer === 0 ? strength : strength * 0.24;
        context.fillStyle = `rgba(255, 158, 62, ${share})`;
        disc(context, left, top, radius + flicker);
      }
    }
    context.globalCompositeOperation = "source-over";
  }
}
