/** Rows from the top of a loaded image down to its lowest pixel with at least
 * `minimumAlpha`, or its whole height when it has no such pixel. */
export function drawnRows(image: HTMLImageElement, minimumAlpha = 1) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null || width === 0 || height === 0) {
    return height;
  }
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, width, height);
  const lowest = data.findLastIndex(
    (value, index) => index % 4 === 3 && value >= minimumAlpha
  );
  return lowest === -1 ? height : Math.floor(lowest / 4 / width) + 1;
}
