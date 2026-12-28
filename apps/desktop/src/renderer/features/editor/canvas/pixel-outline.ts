/** Screen pixels per stripe of a highlighted area. */
const STRIPE = 4;
/** One outline per pixel stays quick up to this many pixels. */
const MAX_OUTLINED = 20_000;

/** Neighbors in a row become one run: a large image can mark a million pixels. */
export function pixelRuns(indices: readonly number[], width: number) {
  const runs: { x: number; y: number; length: number }[] = [];
  let next = -1;
  for (const index of indices) {
    const run = runs.at(-1);
    if (run !== undefined && index === next && index % width !== 0) {
      run.length += 1;
    } else {
      runs.push({
        x: index % width,
        y: Math.floor(index / width),
        length: 1,
      });
    }
    next = index + 1;
  }
  return runs;
}

/** Diagonal stripes of one color, repeated over the whole canvas. */
function stripes(ctx: CanvasRenderingContext2D, color: string) {
  const width = Math.max(1, Math.round(STRIPE * devicePixelRatio));
  const tile = document.createElement("canvas");
  tile.width = width * 2;
  tile.height = width * 2;
  const paint = tile.getContext("2d");
  if (paint === null) {
    return null;
  }
  paint.fillStyle = color;
  for (let y = 0; y < tile.height; y += 1) {
    paint.fillRect(-y, y, width, 1);
    paint.fillRect(tile.width - y, y, width, 1);
  }
  return ctx.createPattern(tile, "repeat");
}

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
  if (cell < 4 || indices.length > MAX_OUTLINED) {
    // Two contrasting colors stay visible on art in either of them.
    const runs = pixelRuns(indices, width);
    for (const fill of ["black", stripes(ctx, color) ?? color]) {
      ctx.fillStyle = fill;
      for (const { x, y, length } of runs) {
        ctx.fillRect(
          x * cell,
          y * cell,
          Math.max(length * cell, 1),
          Math.max(cell, 1)
        );
      }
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
