import { useEffect, useRef } from "react";

import type { Recolour } from "./colour";
import { loadImage, repaint } from "./images";

/** The generated picture behind each candidate owl. */
export const ORIGINALS = [
  "/art/world/picture.webp",
  "/art/world/picture-1.webp",
  "/art/world/picture-2.webp",
  "/art/world/picture-3.webp",
];

interface SpriteProps {
  /** File in `/art/world` without its extension. */
  sheet: string;
  /** Cell edge in art pixels. */
  cell: number;
  column?: number;
  row?: number;
  /** CSS pixels per art pixel. */
  scale: number;
  recolour?: Recolour | undefined;
  className?: string;
}

/** One cell of a sheet, drawn at a whole-number scale. */
export function Sprite({
  sheet,
  cell,
  column = 0,
  row = 0,
  scale,
  recolour,
  className,
}: SpriteProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let isActive = true;
    const draw = async () => {
      const image = await loadImage(sheet);
      const context = canvas.current?.getContext("2d");
      if (!isActive || !context) {
        return;
      }

      context.clearRect(0, 0, cell, cell);
      context.drawImage(
        image,
        column * cell,
        row * cell,
        cell,
        cell,
        0,
        0,
        cell,
        cell
      );
      if (recolour && canvas.current) {
        const coloured = repaint(canvas.current, recolour);
        context.clearRect(0, 0, cell, cell);
        context.drawImage(coloured, 0, 0);
      }
    };
    // A sprite that fails to load leaves its frame empty.
    // oxlint-disable-next-line promise/prefer-await-to-then
    draw().catch(() => null);
    return () => {
      isActive = false;
    };
  }, [sheet, cell, column, row, recolour]);
  return (
    <canvas
      aria-hidden="true"
      className={className}
      height={cell}
      ref={canvas}
      style={{ width: cell * scale, height: cell * scale }}
      width={cell}
    />
  );
}
