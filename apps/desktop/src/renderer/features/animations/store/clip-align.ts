import { clipPixelLimit } from "@gameartcraft/contracts";
import type { ClipDocument, ClipFrame } from "@gameartcraft/contracts";

import { joinLabels } from "./join-labels";

type Feet = Pick<ClipFrame, "id" | "hidden" | "feet" | "rootOffset">;

/** An effect is drawn from no character, so no line for feet is shown. */
export const hasFeet = ({ origin }: Pick<ClipDocument, "origin">) =>
  origin.referenceRevisionId !== undefined;

/** How a frame stands. "off" waits for a decision; "air" and "below" are one. */
export function standing({ feet, rootOffset }: Feet) {
  if (feet !== rootOffset) {
    return "off";
  }
  if (feet === 0) {
    return "line";
  }
  return feet > 0 ? "air" : "below";
}

const side = (feet: number) => (feet > 0 ? "above" : "below");

/** The distance as a cell of the strip shows it. */
export function cellHeight(frame: Feet) {
  const { feet } = frame;
  const px = Math.abs(feet);
  if (feet === 0) {
    return "0";
  }
  if (standing(frame) === "off") {
    return `${px} ${feet > 0 ? "up" : "down"}`;
  }
  return `${feet > 0 ? "air" : "below"} ${px}`;
}

/** The same distance in words, e.g. "2 px above the ground line". */
export function heightWords(frame: Feet) {
  const { feet } = frame;
  const px = Math.abs(feet);
  if (feet === 0) {
    return "on the ground line";
  }
  return standing(frame) === "air"
    ? `${px} px in the air`
    : `${px} px ${side(feet)} the ground line`;
}

/** Empty for a frame whose feet stand on the line. */
function placeWords(frame: Feet) {
  const px = Math.abs(frame.feet);
  if (px === 0) {
    return "";
  }
  const state = standing(frame);
  if (state === "air") {
    return `${px} px in the air`;
  }
  return state === "below"
    ? `kept ${px} px below`
    : `${px} px ${side(frame.feet)}`;
}

/** Every frame's height in one line. Hidden frames aren't checked. */
export function heightNote(frames: readonly Feet[]) {
  const checked = frames.filter(({ hidden }) => !hidden);
  const hidden = frames.filter((frame) => frame.hidden);
  const placed = Map.groupBy(checked, placeWords);
  const onLine = placed.get("")?.length ?? 0;
  const names = (some: readonly Feet[]) =>
    joinLabels(some.map(({ id }) => `F${id}`));
  return [
    ...(onLine > 0 ? [`${onLine} on the line`] : []),
    ...[...placed]
      .filter(([words]) => words !== "")
      .map(
        ([words, some]) =>
          `${names(some)} ${some.length === 1 ? "is" : "are"} ${words}`
      ),
    ...(hidden.length > 0 ? [`${names(hidden)} hidden`] : []),
  ].join(" · ");
}

export interface FeetAdvice {
  text: string;
  /** Each choice stores this height and moves the feet to it. */
  choices: readonly { label: string; rootOffset: number }[];
}

/** What the close-up says about the feet, and what can be done. */
export function feetAdvice(frame: Feet): FeetAdvice {
  const { id, feet, rootOffset } = frame;
  const px = Math.abs(feet);
  if (frame.hidden) {
    return {
      text: `F${id} is hidden. It keeps its pivot, but it isn’t checked or placed in the sheet.`,
      choices: [],
    };
  }
  const toLine = { label: "Put on the line", rootOffset: 0 };
  const state = standing(frame);
  if (state === "line") {
    return { text: "The feet stand on the ground line.", choices: [] };
  }
  if (state !== "off") {
    return {
      text: `You kept this height. Root offset records it, so the pivot stays on the ground line.`,
      choices: [toLine],
    };
  }
  if (feet === 0) {
    return {
      text: `The feet stand on the line, but root offset asks for ${rootOffset} px.`,
      choices: [
        {
          label: `${rootOffset > 0 ? "Lift" : "Lower"} ${Math.abs(rootOffset)} px`,
          rootOffset,
        },
        { label: "Keep on the line", rootOffset: 0 },
      ],
    };
  }
  return feet > 0
    ? {
        text: "Both feet are off the ground here. A step or a small hop? You know which.",
        choices: [
          { label: `Lower ${px} px`, rootOffset: 0 },
          { label: "Keep in the air", rootOffset: feet },
        ],
      }
    : {
        text: "The feet go below the ground line here. A slip, or a step down? You know which.",
        choices: [
          { label: `Raise ${px} px`, rootOffset: 0 },
          { label: "Keep below", rootOffset: feet },
        ],
      };
}

/** Frames whose drawing touches an edge. The canvas itself never cuts one. */
export function edgeNote(frames: readonly ClipFrame[]) {
  const touching = frames.filter(
    ({ hidden, edge }) => !hidden && edge !== null
  );
  if (touching.length === 0) {
    return "none";
  }
  return touching.length > 2
    ? `none, ${touching.length} at edge`
    : `none, ${joinLabels(touching.map(({ id }) => `F${id}`))} at edge`;
}

/** The whole number a text names, or nothing when it can't be applied. */
export function pixelValue(text: string) {
  const value = Number(text.trim().replace("−", "-"));
  return text.trim() !== "" &&
    Number.isInteger(value) &&
    Math.abs(value) <= clipPixelLimit
    ? value
    : undefined;
}

export const clampPixel = (value: number) =>
  Math.min(clipPixelLimit, Math.max(-clipPixelLimit, value));

export const pixelProblem = `Type a whole number from −${clipPixelLimit} to ${clipPixelLimit}.`;
