import type { CleanupPoint } from "@gameartcraft/contracts";
import { describe, expect, it } from "vitest";

import { appendBlocks } from "../src/renderer/features/editor/canvas/cleanup-stroke";

const block = 3;

/** Every pixel the core erases: square stamps along Bresenham lines. */
function erased(paths: CleanupPoint[][], size: number) {
  const pixels = new Set<string>();
  const stamp = ({ x, y }: CleanupPoint) => {
    const half = Math.floor(size / 2);
    for (let row = y - half; row < y - half + size; row += 1) {
      for (let column = x - half; column < x - half + size; column += 1) {
        pixels.add(`${column},${row}`);
      }
    }
  };
  for (const path of paths) {
    let previous: CleanupPoint | undefined;
    for (const point of path) {
      if (previous !== undefined) {
        // Snapped paths only turn on block centres, so each leg is straight.
        if (previous.x !== point.x && previous.y !== point.y) {
          throw new Error("Unsnapped path");
        }
        const length = Math.abs(point.x - previous.x + point.y - previous.y);
        for (let step = 0; step <= length; step += 1) {
          stamp({
            x: previous.x + Math.sign(point.x - previous.x) * step,
            y: previous.y + Math.sign(point.y - previous.y) * step,
          });
        }
      }
      stamp(point);
      previous = point;
    }
  }
  return pixels;
}

describe("eraser on a scaled sprite", () => {
  it.each([1, 2, 3, 4])(
    "erases whole enlarged pixels with brush %i",
    (brush) => {
      const paths: CleanupPoint[][] = [];
      const size = brush * block;
      const samples: CleanupPoint[] = [
        { x: 31, y: 40 },
        { x: 52, y: 47 },
        { x: 52, y: 80 },
        { x: 33, y: 99 },
      ];
      for (let index = 1; index < samples.length; index += 1) {
        appendBlocks(paths, [samples[index - 1], samples[index]], {
          block,
          size,
          joined: index > 1,
        });
      }
      const pixels = erased(paths, size);
      const blocks = new Set(
        [...pixels].map((pixel) =>
          pixel
            .split(",")
            .map((value) => Math.floor(Number(value) / block))
            .join(",")
        )
      );
      expect(pixels.size).toBe(blocks.size * block * block);
      expect(blocks.has("10,13")).toBeTruthy();
      expect(blocks.has("11,33")).toBeTruthy();
    }
  );

  it("keeps a long straight drag to two points", () => {
    const paths: CleanupPoint[][] = [];
    for (let x = 0; x < 120; x += 7) {
      appendBlocks(
        paths,
        [
          { x, y: 4 },
          { x: x + 7, y: 4 },
        ],
        { block, size: block, joined: x > 0 }
      );
    }
    expect(paths).toHaveLength(1);
    expect(paths[0]).toHaveLength(2);
  });
});
