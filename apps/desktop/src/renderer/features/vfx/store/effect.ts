import type { VfxEffect, VfxMeasure, VfxRecipe } from "@gameartcraft/contracts";

import { clipTimeline } from "../../animations/store/clip-timeline";

export type VfxFrame = VfxEffect["frames"][number];
type Counted = Exclude<
  {
    [Key in keyof VfxMeasure]: VfxMeasure[Key] extends number ? Key : never;
  }[keyof VfxMeasure],
  undefined
>;

export const matteColour = ({ source, edge }: VfxEffect) =>
  source.background ?? edge?.embeddedMatte ?? null;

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
    return high < 0.15 ? "black" : "gray";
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
    ...(edgeColour === null ? [] : [`edge color ${edgeColour}`]),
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

export type Timed = readonly { durationMs: number }[];

/** What plays when, by the index of each frame. */
export function effectTimeline(frames: Timed) {
  const timeline = clipTimeline(
    frames.map(({ durationMs }, id) => ({ id, hidden: false, durationMs }))
  );
  const { lengthMs, startOf } = timeline;
  const indexAt = (ms: number) => timeline.frameAt(ms)?.id ?? 0;
  return {
    lengthMs,
    startOf,
    indexAt,
    /** When the frame on screen at `ms` ends. */
    endAt: (ms: number) => {
      const index = indexAt(ms);
      return startOf(index) + (frames[index]?.durationMs ?? 0);
    },
  };
}

/** "8 × 80 ms", or the length when the frames differ. */
export function timing(frames: Timed) {
  const [first] = frames;
  return first !== undefined &&
    frames.every(({ durationMs }) => durationMs === first.durationMs)
    ? `${frames.length} × ${first.durationMs} ms`
    : `${plural(frames.length, "frame")} · ${effectTimeline(frames).lengthMs} ms`;
}

/** Without a sent part the app guesses which colors are the effect’s own, so a
 * thick rim can pass for art. */
export const rimIsGuess = ({ source, edge }: VfxEffect) =>
  source.background !== null &&
  edge?.ownColours.every(({ part }) => part === null) === true;

/** The caption of a frame without a found rim; a guess only gives the count. */
export const noRim = (guess: boolean) => (guess ? "0 px" : "no rim");
