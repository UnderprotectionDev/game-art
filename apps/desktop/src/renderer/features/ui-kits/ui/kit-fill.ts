/** What is wrong with a picture that should be solid inside and empty around. */
export type FillFault = "hollow" | "background";

/** Reads RGBA pixels. A hole shows in the middle third, a background that was
 * never removed shows in a corner. */
export function fillFault(
  data: Uint8ClampedArray,
  width: number,
  height: number
): FillFault | undefined {
  const alpha = (x: number, y: number) => data[(y * width + x) * 4 + 3] ?? 0;
  let holes = 0;
  let middle = 0;
  for (
    let y = Math.floor(height / 3);
    y < Math.ceil((height * 2) / 3);
    y += 1
  ) {
    for (
      let x = Math.floor(width / 3);
      x < Math.ceil((width * 2) / 3);
      x += 1
    ) {
      middle += 1;
      holes += alpha(x, y) < 200 ? 1 : 0;
    }
  }
  // A stray soft pixel is not a hole.
  if (holes > middle / 20) {
    return "hollow";
  }
  const corners = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ] as const;
  return corners.some(([x, y]) => alpha(x, y) >= 128)
    ? "background"
    : undefined;
}

export async function pictureFillFault(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null) {
    return null;
  }
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return fillFault(data, canvas.width, canvas.height) ?? null;
}
