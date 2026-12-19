// Procedural, content-neutral test images for the lab (17 plan 1.4):
// geometric pixel shapes, a gradient and a checkerboard alpha area.
// Client only: call from effects or event handlers, never during SSR.

export function drawTestSprite(size = 32): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return canvas;
  }
  const cell = Math.max(1, Math.floor(size / 8));
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const isDark = (x / cell + y / cell) % 2 === 0;
      ctx.fillStyle = isDark ? "#3a3a44" : "#55555f";
      ctx.fillRect(x, y, cell, cell);
    }
  }
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, "#e8734a");
  gradient.addColorStop(0.5, "#d9c25a");
  gradient.addColorStop(1, "#4a9be8");
  ctx.fillStyle = gradient;
  const inset = Math.round(size * 0.2);
  ctx.fillRect(inset, inset, size - inset * 2, Math.round(size * 0.35));
  ctx.fillStyle = "#7fd98a";
  ctx.beginPath();
  ctx.moveTo(size / 2, size * 0.55);
  ctx.lineTo(size * 0.8, size * 0.85);
  ctx.lineTo(size * 0.2, size * 0.85);
  ctx.closePath();
  ctx.fill();
  return canvas;
}

/** Same sprite as a data URL, for components that take an image `src`. */
export function testSpriteUrl(size = 32) {
  return drawTestSprite(size).toDataURL("image/png");
}
