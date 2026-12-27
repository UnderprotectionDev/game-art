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

/** Middle of the lowest foot, in picture px. Of two feet on the same row it
 * is the one nearest the pivot. */
function feetColumn(image: HTMLImageElement, pivotX: number) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const context = new OffscreenCanvas(width, height).getContext("2d");
  if (!context) {
    return width / 2;
  }
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, width, height);
  for (let y = height - 1; y >= 0; y -= 1) {
    const opaque = (x: number) => (data[(y * width + x) * 4 + 3] ?? 0) > 0;
    const edges = Array.from({ length: width + 1 }, (_, x) => x).filter(
      (x) => (x < width && opaque(x)) !== (x > 0 && opaque(x - 1))
    );
    const [nearest] = edges
      .flatMap((from, index) =>
        index % 2 === 0 ? [(from + (edges[index + 1] ?? width)) / 2] : []
      )
      .toSorted((a, b) => Math.abs(a - pivotX) - Math.abs(b - pivotX));
    if (nearest !== undefined) {
      return nearest;
    }
  }
  return width / 2;
}

/** Calls `place` with the picture and the close-up's left column on the clip
 * canvas, once the picture is there. Returns a cleanup. */
export function onFeet(
  pictures: ClipPictures,
  { picture, position, pivot }: ClipFrame,
  { columns }: FeetView,
  place: (left: number, image: HTMLImageElement) => void
) {
  const image = pictureImage(pictures, picture);
  let live = true;
  const report = () => {
    if (live && image !== undefined && image.naturalWidth > 0) {
      place(
        Math.round(position.x + feetColumn(image, pivot.x) - columns / 2),
        image
      );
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
