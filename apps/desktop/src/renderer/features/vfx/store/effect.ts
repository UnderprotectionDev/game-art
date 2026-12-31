import type { VfxEffect, VfxMeasure, VfxRecipe } from "@gameartcraft/contracts";

export type VfxFrame = VfxEffect["frames"][number];
type Counted = Exclude<
  {
    [Key in keyof VfxMeasure]: VfxMeasure[Key] extends number ? Key : never;
  }[keyof VfxMeasure],
  undefined
>;

export const untouched: VfxRecipe = {
  edgeColour: null,
  opacity: 100,
  scale: 100,
};

export function sameRecipe(left: VfxRecipe, right: VfxRecipe) {
  return (
    left.edgeColour === right.edgeColour &&
    left.opacity === right.opacity &&
    left.scale === right.scale
  );
}

export function total(
  frames: readonly { measure: VfxMeasure }[],
  key: Counted
) {
  let sum = 0;
  for (const { measure } of frames) {
    sum += measure[key];
  }
  return sum;
}

export const thousands = (count: number) => count.toLocaleString("en-US");
export const px = (count: number) => `${thousands(count)} px`;
/** A frame's cell has no room for the unit after four digits. */
export const cellPx = (count: number) =>
  count < 1000 ? px(count) : thousands(count);
export const plural = (count: number, one: string) =>
  `${count} ${one}${count === 1 ? "" : "s"}`;

/** The numbers, from 1, of the frames that match. */
export function framesWith(
  frames: readonly { measure: VfxMeasure }[],
  matches: (measure: VfxMeasure) => boolean
) {
  return frames.flatMap(({ measure }, index) =>
    matches(measure) ? [index + 1] : []
  );
}

/** "F3 to F7", "F1, F2", or "F1, F3 to F5" with a gap. */
export function frameRange(numbers: readonly number[]) {
  const runs: [number, number][] = [];
  for (const number of numbers) {
    const run = runs.at(-1);
    if (run && run[1] === number - 1) {
      run[1] = number;
    } else {
      runs.push([number, number]);
    }
  }
  return runs
    .map(([from, to]) => {
      if (from === to) {
        return `F${from}`;
      }
      return `F${from}${to === from + 1 ? ", " : " to "}F${to}`;
    })
    .join(", ");
}

const hues = [
  [15, "red"],
  [45, "orange"],
  [70, "yellow"],
  [165, "green"],
  [195, "cyan"],
  [255, "blue"],
  [290, "purple"],
  [345, "pink"],
  [360, "red"],
] as const;

/** What a person calls a "#RRGGBB" colour. */
export function colourName(colour: string) {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map(
    (start) => Number.parseInt(colour.slice(start, start + 2), 16) / 255
  );
  const high = Math.max(red, green, blue);
  const range = high - Math.min(red, green, blue);
  if (range < 0.12) {
    if (high > 0.85) {
      return "white";
    }
    return high < 0.15 ? "black" : "grey";
  }
  const sector = {
    [blue]: 4 + (red - green) / range,
    [green]: 2 + (blue - red) / range,
    [red]: (green - blue) / range,
  }[high];
  const hue = ((sector ?? 0) * 60 + 360) % 360;
  return hues.find(([end]) => hue <= end)?.[1] ?? "red";
}

export const capitalized = (word: string) =>
  `${word[0]?.toUpperCase() ?? ""}${word.slice(1)}`;

/** "0.8×" for a percent of the drawn size. */
export const scaleName = (percent: number) => `${percent / 100}×`;

/** "edge colour 60 · opacity 70", or undefined without a change. */
export function recipeDetail({ edgeColour, opacity, scale }: VfxRecipe) {
  const parts = [
    ...(edgeColour === null ? [] : [`edge colour ${edgeColour}`]),
    ...(opacity === 100 ? [] : [`opacity ${opacity}`]),
    ...(scale === 100 ? [] : [`scale ${scale / 100}`]),
  ];
  return parts.length === 0 ? undefined : parts.join(" · ");
}

/** What the edit made of the effect: "edges cleaned", "fainter". */
export function recipeResult({ edgeColour, opacity, scale }: VfxRecipe) {
  return [
    ...(edgeColour === null ? [] : ["edges cleaned"]),
    ...(opacity === 100 ? [] : ["fainter"]),
    ...(scale === 100 ? [] : ["smaller"]),
  ].join(", ");
}

export const isVariant = ({ opacity, scale }: VfxRecipe) =>
  opacity < 100 || scale < 100;

export function clipLength(frames: readonly { durationMs: number }[]) {
  let ms = 0;
  for (const { durationMs } of frames) {
    ms += durationMs;
  }
  return ms;
}

/** The frame on screen at `ms`, and when it ends. */
export function frameAt(frames: readonly { durationMs: number }[], ms: number) {
  let endMs = 0;
  for (const [index, { durationMs }] of frames.entries()) {
    endMs += durationMs;
    if (ms < endMs) {
      return { index, endMs };
    }
  }
  return { index: Math.max(0, frames.length - 1), endMs };
}

/** "8 × 80 ms", or the length when the frames differ. */
export function timing(frames: readonly { durationMs: number }[]) {
  const [first] = frames;
  return first !== undefined &&
    frames.every(({ durationMs }) => durationMs === first.durationMs)
    ? `${frames.length} × ${first.durationMs} ms`
    : `${plural(frames.length, "frame")} · ${clipLength(frames)} ms`;
}
