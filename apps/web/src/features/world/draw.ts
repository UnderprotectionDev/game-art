import type { Picture } from "./images";

/** Edge of one map block, in art pixels. */
export const CELL = 16;

export interface View {
  width: number;
  height: number;
  x: number;
  y: number;
}

export interface Land {
  ground: Picture;
  terrain: Picture;
  props: Picture;
}

/** Stable noise, so scrolling back undoes exactly what scrolling built. */
export function noise(a: number, b: number) {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43_758.5453;
  return value - Math.floor(value);
}

/** A hard-edged pixel circle: canvas arcs would blur the edge. */
export function disc(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number
) {
  for (let row = -Math.floor(radius); row <= radius; row += 2) {
    const half = Math.round(Math.sqrt(radius * radius - row * row) / 2) * 2;
    context.fillRect(Math.round(x) - half, Math.round(y) + row, half * 2, 2);
  }
}

/** Dashed frame that keeps a place for art the map does not have yet. */
export function outline(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  colour = "rgba(255, 255, 255, 0.42)"
) {
  const left = Math.round(x);
  const top = Math.round(y);
  context.fillStyle = colour;
  for (let i = 0; i < w; i += 8) {
    context.fillRect(left + i, top, Math.min(4, w - i), 1);
    context.fillRect(left + i, top + h - 1, Math.min(4, w - i), 1);
  }
  for (let i = 0; i < h; i += 8) {
    context.fillRect(left, top + i, 1, Math.min(4, h - i));
    context.fillRect(left + w - 1, top + i, 1, Math.min(4, h - i));
  }
}

export function drawCell(
  context: CanvasRenderingContext2D,
  sheet: Picture,
  cell: number,
  column: number,
  row: number,
  x: number,
  y: number
) {
  context.drawImage(
    sheet,
    column * cell,
    row * cell,
    cell,
    cell,
    x,
    y,
    cell,
    cell
  );
}
