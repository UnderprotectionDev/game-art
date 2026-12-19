import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { Physics2DPlugin } from "gsap/Physics2DPlugin";
import { useEffect, useRef, useState } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

// Falling pixels with Physics2DPlugin
// (https://gsap.com/docs/v3/Plugins/Physics2DPlugin/): the image is sampled
// into a grid of cells; when `fallen` turns on, each cell gets a random
// launch velocity and angle and drops under gravity; turning it off brings
// the cells back on a stepped ease.

gsap.registerPlugin(useGSAP, Physics2DPlugin);

export interface PixelFallProps {
  src: string;
  /** Cells per side the image is sampled into. */
  cells?: number;
  /** Rendered size of one cell in px (integer). */
  cellSize?: number;
  /** Controlled: true drops the cells, false reassembles them. */
  fallen: boolean;
  gravity?: number;
  /** Launch speed range in px/s. */
  velocity?: [number, number];
  /** Launch angle range in degrees (270 points up). */
  angle?: [number, number];
  duration?: number;
  /** Extra room below the image the cells fall through. */
  fallDistance?: number;
  alt?: string;
  className?: string;
}

const DEFAULT_VELOCITY: [number, number] = [120, 420];
const DEFAULT_ANGLE: [number, number] = [230, 310];

interface Cell {
  key: string;
  color: string;
}

async function sampleCells(src: string, cells: number): Promise<Cell[]> {
  const image = new Image();
  image.src = src;
  try {
    await image.decode();
  } catch {
    return [];
  }
  const canvas = document.createElement("canvas");
  canvas.width = cells;
  canvas.height = cells;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return [];
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0, cells, cells);
  const { data } = ctx.getImageData(0, 0, cells, cells);
  const result: Cell[] = [];
  for (let i = 0; i < cells * cells; i += 1) {
    const a = (data[i * 4 + 3] ?? 0) / 255;
    result.push({
      key: String(i),
      color:
        a === 0
          ? "transparent"
          : `rgb(${data[i * 4] ?? 0} ${data[i * 4 + 1] ?? 0} ${data[i * 4 + 2] ?? 0} / ${a})`,
    });
  }
  return result;
}

export function PixelFall({
  src,
  cells = 16,
  cellSize = 8,
  fallen,
  gravity = 900,
  velocity = DEFAULT_VELOCITY,
  angle = DEFAULT_ANGLE,
  duration = 1.6,
  fallDistance = 160,
  alt,
  className,
}: PixelFallProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [grid, setGrid] = useState<Cell[]>([]);
  const isStatic = useStaticMotion();
  const size = Math.max(1, Math.round(cellSize));
  const [vMin, vMax] = velocity;
  const [aMin, aMax] = angle;

  useEffect(() => {
    let isAlive = true;
    const load = async () => {
      const result = await sampleCells(src, cells);
      if (isAlive) {
        setGrid(result);
      }
    };
    void load();
    return () => {
      isAlive = false;
    };
  }, [src, cells]);

  useGSAP(
    () => {
      const pixels = gsap.utils.toArray<HTMLElement>(
        "[data-pixel]",
        rootRef.current
      );
      if (pixels.length === 0) {
        return;
      }
      if (isStatic) {
        // Finished state: assembled image, or cells gone.
        gsap.set(pixels, { x: 0, y: 0, autoAlpha: fallen ? 0 : 1 });
        return;
      }
      if (fallen) {
        gsap.set(pixels, { autoAlpha: 1 });
        for (const pixel of pixels) {
          gsap.to(pixel, {
            duration,
            delay: gsap.utils.random(0, 0.3),
            overwrite: true,
            physics2D: {
              velocity: gsap.utils.random(vMin, vMax),
              angle: gsap.utils.random(aMin, aMax),
              gravity,
            },
          });
        }
      } else {
        gsap.to(pixels, {
          x: 0,
          y: 0,
          autoAlpha: 1,
          duration: 0.6,
          ease: "steps(6)",
          overwrite: true,
          stagger: { amount: 0.3, from: "random" },
        });
      }
    },
    {
      scope: rootRef,
      dependencies: [
        fallen,
        isStatic,
        grid,
        gravity,
        vMin,
        vMax,
        aMin,
        aMax,
        duration,
      ],
    }
  );

  return (
    <div
      className={cn("relative overflow-hidden", className)}
      style={{ width: cells * size, paddingBottom: fallDistance }}
    >
      <div
        aria-label={alt}
        className="grid"
        ref={rootRef}
        role={alt === undefined ? undefined : "img"}
        style={{
          gridTemplateColumns: `repeat(${cells}, ${size}px)`,
          gridAutoRows: `${size}px`,
        }}
      >
        {grid.map((cell) => (
          <span
            className="block"
            data-pixel
            key={cell.key}
            style={{ backgroundColor: cell.color }}
          />
        ))}
      </div>
    </div>
  );
}

export default PixelFall;
