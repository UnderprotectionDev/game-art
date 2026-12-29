/** Fainter pixels are a soft edge or a shadow, not a foot. */
const solidAlpha = 128;

/** Rows from the top of a loaded image down to its lowest solid pixel, or its
 * whole height when nothing in it is solid. */
export function standingRow(image: HTMLImageElement) {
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
    (value, index) => index % 4 === 3 && value >= solidAlpha
  );
  return lowest === -1 ? height : Math.floor(lowest / 4 / width) + 1;
}
