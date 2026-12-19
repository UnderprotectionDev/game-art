import { drawTestSprite } from "./test-image";

// Neutral procedural variants of the lab test sprite for the GSAP demos
// that need several distinct images. Client only.

/** Test sprite with its hue rotated, drawn at `width`×`height` (integer scale, centred). */
export function testSpriteVariant(
  index: number,
  width = 64,
  height = 64,
  size = 16
): string {
  const sprite = drawTestSprite(size);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return canvas.toDataURL("image/png");
  }
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = index % 2 === 0 ? "#262626" : "#404040";
  ctx.fillRect(0, 0, width, height);
  ctx.filter = `hue-rotate(${(index * 67) % 360}deg)`;
  const scale = Math.max(1, Math.floor(Math.min(width, height) / size));
  const drawn = size * scale;
  ctx.drawImage(
    sprite,
    Math.floor((width - drawn) / 2),
    Math.floor((height - drawn) / 2),
    drawn,
    drawn
  );
  return canvas.toDataURL("image/png");
}

export function testSpriteVariants(
  count: number,
  width?: number,
  height?: number,
  size?: number
): string[] {
  return Array.from({ length: count }, (_, index) =>
    testSpriteVariant(index, width, height, size)
  );
}
