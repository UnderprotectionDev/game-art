import { useState } from "react";

import { wholeWidth } from "../tile-layout";
import type { TerrainZoom } from "./terrain-frame";
import { groundSize } from "./terrain-layout";

/** The width a tile has at first, or the closest one without half pixels. */
const usualCell = 64;
const smallest = 16;
const largest = 256;
const scales = [1 / 8, 1 / 4, 1 / 2, 1, 2, 3, 4, 6, 8, 12, 16];

/** How many times larger than its pixels a tile is drawn at first. */
export const usualScale = (tileSize: number) =>
  wholeWidth(tileSize, usualCell) / tileSize;

/** The scales that keep every pixel of a tile the same size. */
export function scaleSteps(tileSize: number) {
  return scales.filter((scale) => {
    const cell = tileSize * scale;
    return (
      scale === 1 ||
      (Number.isInteger(cell) && cell >= smallest && cell <= largest)
    );
  });
}

export function fittingScale(
  tileSize: number,
  room: { width: number; height: number },
  sizeAt: (cell: number) => { width: number; height: number }
) {
  const steps = scaleSteps(tileSize);
  return (
    steps.findLast((scale) => {
      const { width, height } = sizeAt(tileSize * scale);
      return width <= room.width && height <= room.height;
    }) ??
    steps[0] ??
    1
  );
}

export const scaleText = (scale: number) => `${Number(scale.toFixed(2))}×`;

/** The zoom of a stage that shows sample grounds. */
export function useGroundZoom(tileSize: number): {
  cell: number;
  zoom: TerrainZoom;
} {
  const [scale, setScale] = useState(usualScale(tileSize));
  return {
    cell: tileSize * scale,
    zoom: {
      tileSize,
      scale,
      onScale: setScale,
      sizeAt: (cell) => ({
        width: groundSize.columns * cell,
        height: groundSize.rows * cell,
      }),
    },
  };
}
