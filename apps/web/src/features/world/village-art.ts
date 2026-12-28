import { parse, split } from "./colour";
import type { Recolour } from "./colour";
import { loadImage } from "./images";
import type { Picture } from "./images";
import { repaint, repaintInBands } from "./repaint";

/** The lights of the last scene; each one is a full set of drawings. */
export const MOODS = ["Night", "Aurora", "Dawn", "Snow"] as const;
export type Mood = (typeof MOODS)[number];

export const pathOf = (mood: Mood, part: string) =>
  `valley/${mood.toLowerCase()}-${part}`;

/** The street in the colours of one light. */
export interface Dress {
  mood: Mood;
  /** The houses side by side, and a willow after them. */
  street: Picture;
  /** Only the windows and lanterns of that sheet, with their light out. */
  dark: Picture;
  /** Folk, moving parts, props, the airship and the paper birds. */
  cast: Picture;
  /** Smoke of the cast in the colour of a potion. */
  fog: Picture;
  /** The front row of grass, over every foot. */
  near: Picture;
}

/** Everything that glows by itself looks the same in every light. */
export interface Lights {
  sheet: Picture;
  hero: Picture;
}

/** One sheet cell: size, first row in the picture, frames in each row. */
export interface Cells {
  w: number;
  h: number;
  top: number;
}
export const LIFE: Cells = { w: 72, h: 48, top: 0 };
export const PROPS: Cells = { w: 64, h: 64, top: 384 };
export const FOLK: Cells = { w: 48, h: 48, top: 640 };
export const FLIERS: Cells = { w: 90, h: 64, top: 1024 };
export const LIGHTS: Cells = { w: 90, h: 64, top: 0 };

/** Colours of the drawn scenery from dark to bright, 32 steps of light each. */
const RAMPS: Record<Mood, string> = {
  Night: "000000 ffffff",
  Aurora: "061129 142445 433f63 6fa38a cbd59a f4f1b4",
  Dawn: "170b38 3a1c52 6b2c62 b24d6b e8875f fcb566",
  Snow: "0c1440 1c2f78 3f62b4 7fa6e0 c4defa f2fbff",
};
/** How far the scenery pulls warm, green and blue colours over. */
const PULL: Record<Mood, [warm: number, green: number, blue: number]> = {
  Night: [0, 0, 0],
  Aurora: [0.16, 0.1, 0.3],
  Dawn: [0.3, 0.5, 0.62],
  Snow: [0.1, 0.12, 0.12],
};

function along(ramp: number[][], light: number) {
  const place = Math.min(ramp.length - 1.001, light / 44);
  const low = ramp[Math.floor(place)] ?? [0, 0, 0];
  const high = ramp[Math.floor(place) + 1] ?? low;
  const share = place % 1;
  return low.map((value, i) => value + ((high[i] ?? value) - value) * share);
}

/** Puts a drawing made for the night into another light. */
function gradeOf(mood: Mood, share = 1): Recolour {
  const ramp = parse(RAMPS[mood]).map(split);
  const [warm, green, blue] = PULL[mood];
  return (r, g, b) => {
    let pull = warm * share;
    if (b > r) {
      pull = blue * share;
    } else if (g > r) {
      pull = green * share;
    }
    const aim = along(ramp, (r + g + b) / 3);
    return [r, g, b].map((value, i) =>
      Math.round(value + ((aim[i] ?? value) - value) * pull)
    );
  };
}

/** A pane or a lantern without its light. */
const unlit: Recolour = (r, g, b) =>
  r > 175 && g > 95 && r - b > 60
    ? [30, 24, 62].map((value) => Math.round(value + g * 0.14))
    : [r, g, b];

/** What comes out of the potion shop. */
const brewed: Recolour = (r, g, b) => [
  Math.round(r * 0.35),
  Math.min(255, Math.round(g * 1.12)),
  Math.min(255, Math.round(b * 0.98)),
];

/** Boxes of the street sheet that hold a light: x, y, width, height. */
export type Box = readonly [x: number, y: number, w: number, h: number];

function cutOut(image: Picture, boxes: readonly Box[]) {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  for (const [x, y, w, h] of boxes) {
    context?.drawImage(image, x, y, w, h, x, y, w, h);
  }
  return canvas;
}

const pause = async () => {
  // oxlint-disable-next-line promise/avoid-new -- A timer has no promise of its own.
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
};

/** Repaints a sheet between frames, so the lights change without a hitch. */
async function repainted(image: Picture, recolour: Recolour) {
  const bands = repaintInBands(image, recolour);
  let step = bands.next();
  while (step.done !== true) {
    // oxlint-disable-next-line no-await-in-loop -- One band a frame.
    await pause();
    step = bands.next();
  }
  return step.value;
}

async function sew(mood: Mood, boxes: readonly Box[]): Promise<Dress> {
  const [night, cast, near] = await Promise.all([
    loadImage(
      mood === "Snow" ? "valley/fair-street-snow" : "valley/fair-street-night"
    ),
    loadImage("valley/fair-cast"),
    loadImage(pathOf(mood, "near")),
  ]);
  const grade = gradeOf(mood);
  const isPlain = mood === "Night";
  const street = isPlain ? night : await repainted(night, grade);
  // Folk stand closer to the lamps than the houses do.
  const dressed = isPlain ? cast : await repainted(cast, gradeOf(mood, 0.55));
  return {
    mood,
    street,
    dark: repaint(cutOut(street, boxes), unlit),
    cast: dressed,
    fog: repaint(dressed, brewed, { top: 0, height: LIFE.h }),
    near,
  };
}

const dresses = new Map<Mood, Promise<Dress>>();

/** The street for a light, painted once. */
export async function dressOf(mood: Mood, boxes: readonly Box[]) {
  const known = dresses.get(mood);
  if (known) {
    return await known;
  }
  const next = sew(mood, boxes);
  dresses.set(mood, next);
  try {
    return await next;
  } catch (error) {
    dresses.delete(mood);
    throw error;
  }
}

export async function openLights(): Promise<Lights> {
  const [sheet, hero] = await Promise.all([
    loadImage("valley/fair-lights"),
    loadImage("hero"),
  ]);
  return { sheet, hero };
}
