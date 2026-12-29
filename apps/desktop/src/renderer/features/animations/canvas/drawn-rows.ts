export interface DrawnBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The box around every pixel of a loaded image with at least `minimumAlpha`,
 * or the whole image when it has no such pixel. */
export function drawnBox(image: HTMLImageElement, minimumAlpha = 1): DrawnBox {
  const { naturalWidth: width, naturalHeight: height } = image;
  const whole = { left: 0, top: 0, width, height };
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null || width === 0 || height === 0) {
    return whole;
  }
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, width, height);
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) >= minimumAlpha) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = y;
      }
    }
  }
  return bottom === -1
    ? whole
    : { left, top, width: right - left + 1, height: bottom - top + 1 };
}

/** Rows from the top of a loaded image down to its lowest drawn pixel. */
export function drawnRows(image: HTMLImageElement, minimumAlpha = 1) {
  const { top, height } = drawnBox(image, minimumAlpha);
  return top + height;
}
