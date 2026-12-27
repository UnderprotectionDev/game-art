import { silhouette } from "./loop-outline";
import type { Mask } from "./loop-outline";

/** Cells of one size, side by side in one row. */
export interface SheetGrid {
  count: number;
  cell: { width: number; height: number };
}

/** Draws one cell at one canvas pixel per picture pixel. */
export function paintCell(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  { cell: { width, height } }: SheetGrid,
  index: number
) {
  const context = canvas.getContext("2d");
  context?.clearRect(0, 0, width, height);
  context?.drawImage(image, -index * width, 0);
}

const masks = new WeakMap<HTMLImageElement, Mask[]>();
// The pivot check traces the solid body, using the core's edge threshold.
const bodyAlpha = 128;

function cellMasks(image: HTMLImageElement, { count, cell }: SheetGrid) {
  const known =
    masks.get(image) ??
    Array.from({ length: count }, (_, index) =>
      silhouette(image, { x: -index * cell.width, y: 0 }, cell, bodyAlpha)
    );
  masks.set(image, known);
  return known;
}

/** The covered pixels, one rectangle for each run in a row. */
function addShape(path: Path2D, mask: Mask, { cell }: SheetGrid, zoom: number) {
  for (let y = 0; y < cell.height; y += 1) {
    let start: number | undefined;
    for (let x = 0; x <= cell.width; x += 1) {
      if (mask(x, y)) {
        start ??= x;
      } else if (start !== undefined) {
        path.rect(start * zoom, y * zoom, (x - start) * zoom, zoom);
        start = undefined;
      }
    }
  }
}

/** A line along the inside of the shape's edge. */
function addOutline(
  path: Path2D,
  mask: Mask,
  { cell }: SheetGrid,
  zoom: number,
  line: number
) {
  const thin = Math.min(line, zoom);
  const far = zoom - thin;
  for (let y = 0; y < cell.height; y += 1) {
    for (let x = 0; x < cell.width; x += 1) {
      if (mask(x, y)) {
        const left = x * zoom;
        const top = y * zoom;
        if (!mask(x - 1, y)) {
          path.rect(left, top, thin, zoom);
        }
        if (!mask(x + 1, y)) {
          path.rect(left + far, top, thin, zoom);
        }
        if (!mask(x, y - 1)) {
          path.rect(left, top, zoom, thin);
        }
        if (!mask(x, y + 1)) {
          path.rect(left, top + far, zoom, thin);
        }
      }
    }
  }
}

function fillPath(
  context: CanvasRenderingContext2D,
  path: Path2D,
  opacity: number
) {
  context.globalAlpha = opacity;
  context.fill(path);
}

/** Every cell's shape and outline on one pivot. Shapes add up, so the part
 * all cells share is the lightest. `zoom` canvas pixels are one picture
 * pixel, and `line` is the thickness of an outline. */
export function paintStack(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  grid: SheetGrid,
  { zoom, line }: { zoom: number; line: number }
) {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = getComputedStyle(canvas).getPropertyValue(
    "--color-workbench-info-soft"
  );
  const union = new Path2D();
  const outlines = new Path2D();
  // Seven cells reach the same strength, whatever the number of cells is.
  const each = 1 - (1 - 0.174) ** (1 / grid.count);
  for (const mask of cellMasks(image, grid)) {
    const shape = new Path2D();
    addShape(shape, mask, grid, zoom);
    fillPath(context, shape, each);
    union.addPath(shape);
    addOutline(outlines, mask, grid, zoom, line);
  }
  fillPath(context, union, 0.03);
  fillPath(context, outlines, 0.5);
}

/** The outline of one cell, over the stack. */
export function paintCellOutline(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  grid: SheetGrid,
  {
    index,
    zoom,
    line,
  }: {
    index: number;
    zoom: number;
    line: number;
  }
) {
  const context = canvas.getContext("2d");
  const mask = context && cellMasks(image, grid)[index];
  if (!context || !mask) {
    return;
  }
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = getComputedStyle(canvas).getPropertyValue(
    "--color-workbench-selection-light"
  );
  const outline = new Path2D();
  addOutline(outline, mask, grid, zoom, line);
  fillPath(context, outline, 1);
}
