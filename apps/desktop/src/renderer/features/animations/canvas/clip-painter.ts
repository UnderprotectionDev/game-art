import type { ClipFrame } from "@gameartcraft/contracts";

/** One frame of a stack. Ghosts are tinted so they never read as the frame. */
export interface ClipLayer {
  frame: ClipFrame;
  ghost?: "before" | "after";
}

export type ClipPictures = Readonly<Record<string, string>>;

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

/** Draws the layers at one canvas pixel per picture pixel; CSS enlarges the
 * canvas in whole steps. Returns a cleanup that stops a late redraw. */
export function paintClip(
  canvas: HTMLCanvasElement,
  layers: readonly ClipLayer[],
  pictures: ClipPictures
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
        const { x, y } = frame.position;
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

interface EdgeContact {
  side: "left" | "right" | "top" | "bottom";
  /** The touching span along that side, in picture px. */
  from: number;
  to: number;
}

/** Which side of its picture a frame touches. */
function edgeContact(
  pictures: ClipPictures,
  picture: string
): EdgeContact | undefined {
  const image = pictureImage(pictures, picture);
  if (image?.complete !== true || image.naturalWidth === 0) {
    return undefined;
  }
  const size = image.naturalWidth;
  const context = new OffscreenCanvas(size, size).getContext("2d", {
    willReadFrequently: true,
  });
  if (!context) {
    return undefined;
  }
  context.drawImage(image, 0, 0);
  const strips = {
    right: context.getImageData(size - 1, 0, 1, size),
    left: context.getImageData(0, 0, 1, size),
    top: context.getImageData(0, 0, size, 1),
    bottom: context.getImageData(0, size - 1, size, 1),
  };
  for (const side of ["right", "left", "top", "bottom"] as const) {
    const { data } = strips[side];
    const touching = Array.from({ length: size }, (_, index) => index).filter(
      (index) => (data[index * 4 + 3] ?? 0) > 0
    );
    const [from] = touching;
    if (from !== undefined) {
      return { side, from, to: (touching.at(-1) ?? from) + 1 };
    }
  }
  return undefined;
}

const share = (px: number, of: number) => `${(px / of) * 100}%`;

/** Points `element` at the side a frame touches, once its picture is there.
 * The core decides whether it touches at all. */
export function markEdge(
  element: HTMLElement,
  pictures: ClipPictures,
  { picture, position }: ClipFrame,
  canvas: { width: number; height: number }
) {
  let live = true;
  const place = () => {
    const contact = live ? edgeContact(pictures, picture) : undefined;
    const image = pictureImage(pictures, picture);
    if (contact === undefined || image === undefined) {
      return;
    }
    const upright = contact.side === "left" || contact.side === "right";
    const [offset, size] = upright
      ? [position.y, canvas.height]
      : [position.x, canvas.width];
    const across = upright
      ? position.x + (contact.side === "right" ? image.naturalWidth : 0)
      : position.y + (contact.side === "bottom" ? image.naturalHeight : 0);
    element.dataset.side = contact.side;
    element.style.setProperty("--from", share(offset + contact.from, size));
    element.style.setProperty("--span", share(contact.to - contact.from, size));
    element.style.setProperty(
      "--across",
      share(across, upright ? canvas.width : canvas.height)
    );
  };
  place();
  pictureImage(pictures, picture)?.addEventListener("load", place, {
    once: true,
  });
  return () => {
    live = false;
  };
}
