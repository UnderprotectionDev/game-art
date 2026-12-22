/** Highlight individual pixels in canvas coordinates, including at low zoom. */
export function drawPixelOutline(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  width: number,
  indices: readonly number[]
) {
  const cell = ctx.canvas.width / width;
  const style = getComputedStyle(canvas);
  const color =
    style.getPropertyValue("--color-workbench-warning").trim() || "orange";
  ctx.save();
  if (cell < 4) {
    ctx.fillStyle = color;
    for (const index of indices) {
      const x = index % width;
      const y = Math.floor(index / width);
      ctx.fillRect(x * cell, y * cell, Math.max(cell, 1), Math.max(cell, 1));
    }
  } else {
    const line = Math.max(1, Math.round(cell / 8));
    ctx.strokeStyle = color;
    ctx.lineWidth = line;
    for (const index of indices) {
      const x = index % width;
      const y = Math.floor(index / width);
      ctx.strokeRect(
        x * cell + line / 2,
        y * cell + line / 2,
        cell - line,
        cell - line
      );
    }
  }
  ctx.restore();
}
