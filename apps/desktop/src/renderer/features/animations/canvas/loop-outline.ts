import type { ClipFrame, ClipTrack } from "@gameartcraft/contracts";

import { pictureImage } from "./clip-painter";
import type { ClipPictures } from "./clip-painter";

/** Whether a canvas pixel is covered; nothing outside the canvas is. */
export type Mask = (x: number, y: number) => boolean;

/** The core counts a pixel from this alpha on as part of the body. Generated
 * pictures have far fainter ones that no eye sees. */
const opaqueFrom = 128;

/** Which canvas pixels a picture covers when it is placed at `position`. */
export function silhouette(
  image: HTMLImageElement,
  position: ClipFrame["position"],
  { width, height }: { width: number; height: number }
): Mask {
  const context = new OffscreenCanvas(width, height).getContext("2d", {
    willReadFrequently: true,
  });
  context?.drawImage(image, position.x, position.y);
  const data = context?.getImageData(0, 0, width, height).data;
  return (x, y) =>
    x >= 0 &&
    y >= 0 &&
    x < width &&
    y < height &&
    (data?.[(y * width + x) * 4 + 3] ?? 0) >= opaqueFrom;
}

function onEdge(mask: Mask, x: number, y: number) {
  return (
    mask(x, y) &&
    !(mask(x - 1, y) && mask(x + 1, y) && mask(x, y - 1) && mask(x, y + 1))
  );
}

/** The last frame's outline and the first one's over its shape, `scale`
 * canvas pixels for each picture pixel. */
export function paintLoopOutline(
  canvas: HTMLCanvasElement,
  { canvas: size, frames, loop }: ClipTrack,
  pictures: ClipPictures,
  scale: number
) {
  let live = true;
  const last = frames.find(({ id }) => id === loop?.last);
  const first = frames.find(({ id }) => id === loop?.first);
  const images = [last, first].map(
    (frame) => frame && pictureImage(pictures, frame.picture)
  );
  const draw = () => {
    const [lastImage, firstImage] = images;
    if (
      !live ||
      last === undefined ||
      first === undefined ||
      lastImage === undefined ||
      firstImage === undefined ||
      lastImage.naturalWidth === 0 ||
      firstImage.naturalWidth === 0
    ) {
      return;
    }
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }
    const style = getComputedStyle(canvas);
    const from = silhouette(lastImage, last.position, size);
    const to = silhouette(firstImage, first.position, size);
    context.clearRect(0, 0, canvas.width, canvas.height);
    const fill = (token: string, covers: Mask) => {
      context.fillStyle = style.getPropertyValue(token);
      for (let y = 0; y < size.height; y += 1) {
        for (let x = 0; x < size.width; x += 1) {
          if (covers(x, y)) {
            context.fillRect(x * scale, y * scale, scale, scale);
          }
        }
      }
    };
    fill("--color-neutral-700", to);
    fill("--color-canvas-onion-prev", (x, y) => onEdge(from, x, y));
    fill("--color-canvas-onion-next", (x, y) => onEdge(to, x, y));
  };
  draw();
  for (const image of images) {
    if (image?.complete === false) {
      image.addEventListener("load", draw, { once: true });
    }
  }
  return () => {
    live = false;
  };
}
