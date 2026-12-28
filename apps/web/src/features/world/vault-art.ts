import type { Picture } from "./images";

export type Context = CanvasRenderingContext2D;

/** A sheet of equal cells; everybody in it stands on the last row. */
export interface Sheet {
  image: Picture;
  width: number;
  height: number;
}

export interface VaultImages {
  hall: Picture;
  /** The mine, the ledge and the far ridge of treasure. */
  rocks: Picture;
  dragon: Picture;
  thieves: Picture;
  /** Mimic and rope goblin. */
  tricks: Picture;
  cart: Picture;
  hatchlings: Picture;
  /** Bat, spider, torch and candle ghost. */
  small: Picture;
}

export const VAULT_SHEETS = [
  "hall",
  "rocks",
  "dragon",
  "thieves",
  "tricks",
  "cart",
  "hatchlings",
  "small",
] as const satisfies readonly (keyof VaultImages)[];

interface Cell {
  column: number;
  row: number;
  /** Middle of the feet. */
  x: number;
  foot: number;
  /** Mirrored: the drawing looks the other way. */
  isFlipped?: boolean;
  /** Only these columns of the cell. */
  only?: [from: number, to: number];
}

export function drawFrame(
  context: Context,
  { image, width, height }: Sheet,
  { column, row, x, foot, isFlipped = false, only = [0, width] }: Cell
) {
  const [from, to] = only;
  const left = Math.round(x) - width / 2;
  const top = Math.round(foot) - height + 1;
  const wide = to - from;
  if (isFlipped) {
    context.save();
    context.translate(left + width, top);
    context.scale(-1, 1);
  }
  context.drawImage(
    image,
    column * width + from,
    row * height,
    wide,
    height,
    isFlipped ? from : left + from,
    isFlipped ? 0 : top,
    wide,
    height
  );
  if (isFlipped) {
    context.restore();
  }
}

/** Contact shadow in hard steps. */
export function drawContact(
  context: Context,
  x: number,
  foot: number,
  half: number
) {
  context.fillStyle = "rgba(24, 6, 26, 0.5)";
  for (const [row, less] of [2, 0, 0, 3].entries()) {
    context.fillRect(
      Math.round(x) - half + less,
      Math.round(foot) - 1 + row,
      (half - less) * 2,
      1
    );
  }
}

/** Frame of a loop at some moment. */
export function loopFrame(time: number, pace: number, frames: number) {
  return Math.floor(Math.max(0, time) / pace) % frames;
}
