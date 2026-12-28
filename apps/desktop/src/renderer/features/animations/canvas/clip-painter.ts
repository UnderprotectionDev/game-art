import type { ClipFrame } from "@gameartcraft/contracts";

/** One frame of a stack. Ghosts are tinted so they never read as the frame. */
export interface ClipLayer {
  frame: ClipFrame;
  ghost?: "before" | "after";
}

export type ClipPictures = Readonly<Record<string, string>>;

/** A canvas length as CSS places it over the enlarged canvas. */
export const share = (px: number, of: number) => `${(px / of) * 100}%`;

const ghostTokens = {
  before: "--color-canvas-onion-prev",
  after: "--color-canvas-onion-next",
} as const;

const images = new WeakMap<ClipPictures, Map<string, HTMLImageElement>>();

export function pictureImage(pictures: ClipPictures, picture: string) {
  const loaded = images.get(pictures) ?? new Map<string, HTMLImageElement>();
  images.set(pictures, loaded);
  const url = pictures[picture];
  const known = loaded.get(picture);
  if (known !== undefined || url === undefined) {
    return known;
  }
  const image = new Image();
  image.src = url;
  loaded.set(picture, image);
  return image;
}

function tinted(image: HTMLImageElement, color: string) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const buffer = new OffscreenCanvas(width, height);
  const context = buffer.getContext("2d");
  context?.drawImage(image, 0, 0);
  if (context) {
    context.fillStyle = color;
    context.globalCompositeOperation = "multiply";
    context.globalAlpha = 0.75;
    context.fillRect(0, 0, width, height);
    context.globalAlpha = 1;
    context.globalCompositeOperation = "destination-in";
    context.drawImage(image, 0, 0);
    context.globalCompositeOperation = "source-atop";
    context.globalAlpha = 0.37;
    context.fillRect(0, 0, width, height);
  }
  return buffer;
}

/** How far a hidden frame's picture reaches past the clip canvas on each side.
 * Only frames that play size the canvas. */
export function hiddenBleed(
  layers: readonly ClipLayer[],
  canvas: { width: number; height: number },
  pictureSize: number
) {
  const bleed = { left: 0, top: 0, right: 0, bottom: 0 };
  for (const { frame } of layers) {
    if (frame.hidden) {
      const { x, y } = frame.position;
      bleed.left = Math.max(bleed.left, -x);
      bleed.top = Math.max(bleed.top, -y);
      bleed.right = Math.max(bleed.right, x + pictureSize - canvas.width);
      bleed.bottom = Math.max(bleed.bottom, y + pictureSize - canvas.height);
    }
  }
  return bleed;
}

/** Draws the layers at one canvas pixel per picture pixel; CSS enlarges the
 * canvas in whole steps. Returns a cleanup that stops a late redraw. */
export function paintClip(
  canvas: HTMLCanvasElement,
  layers: readonly ClipLayer[],
  pictures: ClipPictures,
  /** Where the clip canvas starts on this one. */
  start: { left: number; top: number }
) {
  let live = true;
  const draw = () => {
    const context = canvas.getContext("2d");
    if (!live || !context) {
      return;
    }
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (const { frame, ghost } of layers) {
      const image = pictureImage(pictures, frame.picture);
      if (image !== undefined && image.complete && image.naturalWidth > 0) {
        const x = frame.position.x + start.left;
        const y = frame.position.y + start.top;
        if (ghost === undefined) {
          context.drawImage(image, x, y);
        } else {
          const color = getComputedStyle(canvas).getPropertyValue(
            ghostTokens[ghost]
          );
          context.globalAlpha = 0.5;
          context.drawImage(tinted(image, color), x, y);
          context.globalAlpha = 1;
        }
      }
    }
  };
  draw();
  for (const { frame } of layers) {
    const image = pictureImage(pictures, frame.picture);
    if (image?.complete === false) {
      image.addEventListener("load", draw, { once: true });
    }
  }
  return () => {
    live = false;
  };
}
