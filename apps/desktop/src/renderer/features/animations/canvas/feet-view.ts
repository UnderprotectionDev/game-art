import type { ClipFrame } from "@gameartcraft/contracts";

import { pictureImage } from "./clip-painter";
import type { ClipPictures } from "./clip-painter";

/** Size of the close-up well. */
export const feetWell = { width: 258, height: 148 };

/** The part of the clip canvas around the ground line that shows the feet
 * and the gap, enlarged as far as both fit. */
export function feetView({ feet }: Pick<ClipFrame, "feet">) {
  const below = Math.max(5, 3 - feet);
  const needed = Math.max(4, feet + 4) + below;
  const scale = Math.min(10, Math.max(1, Math.floor(feetWell.height / needed)));
  const rows = Math.ceil(feetWell.height / scale);
  return {
    scale,
    rows,
    columns: Math.ceil(feetWell.width / scale),
    /** Rows shown above the ground line. */
    above: rows - below,
  };
}
export type FeetView = ReturnType<typeof feetView>;

/** The close-up's left column on the clip canvas. */
export function feetLeft(
  { position, feetX }: ClipFrame,
  { columns }: FeetView
) {
  return Math.round(position.x + feetX - columns / 2);
}

/** Calls `draw` with the frame's picture once it is there. Returns a cleanup. */
export function onPicture(
  pictures: ClipPictures,
  { picture }: Pick<ClipFrame, "picture">,
  draw: (image: HTMLImageElement) => void
) {
  const image = pictureImage(pictures, picture);
  let live = true;
  const report = () => {
    if (live && image !== undefined && image.naturalWidth > 0) {
      draw(image);
    }
  };
  report();
  if (image?.complete === false) {
    image.addEventListener("load", report, { once: true });
  }
  return () => {
    live = false;
  };
}
