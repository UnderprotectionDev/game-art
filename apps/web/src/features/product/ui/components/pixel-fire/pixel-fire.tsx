import type { ReactNode } from "react";
import { useEffect, useRef } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

import type { Rgba } from "./fire-field";
import { parsePalette, renderFire } from "./fire-field";
import { useOnScreen } from "./use-on-screen";

export interface PixelFireProps {
  /** Cell edge in CSS pixels (reference: ~9.5 px, a ~128x64 grid). */
  cellSize?: number;
  /** Visual updates per second; time itself runs continuously (reference: ~23/s). */
  fps?: number;
  /** Time multiplier for how fast the silhouette changes. */
  speed?: number;
  /** CSS colors from hot (base) to cool (tips); alpha is respected. */
  palette?: string[];
  /** Typical flame height as a share of the area, 0..1. */
  height?: number;
  /** Time shown when motion is stopped or reduced. */
  staticTime?: number;
  className?: string;
  /** Content drawn above the fire. */
  children?: ReactNode;
}

const DEFAULT_PALETTE = ["#fce49e", "#f8d1ad", "#f6cca4", "#f3c2af", "#e9aeb0"];

interface FireLoopOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  colors: Rgba[];
  cellSize: number;
  fps: number;
  speed: number;
  height: number;
  isRunning: boolean;
  time: { current: number };
}

/** Sizes the cell grid to the root, draws, and (if running) loops. Returns a stop function. */
function startFire(options: FireLoopOptions) {
  const { root, canvas, colors, fps, speed, height, isRunning, time } = options;
  const ctx = canvas.getContext("2d");
  const cell = Math.max(1, options.cellSize);
  const interval = 1000 / Math.max(1, fps);
  let image: ImageData | null = null;
  let frame = 0;
  let lastTick = 0;
  let lastDraw = 0;

  const draw = () => {
    if (image && ctx) {
      renderFire(image, time.current, colors, height);
      ctx.putImageData(image, 0, 0);
    }
  };

  const resize = () => {
    const cols = Math.max(1, Math.ceil(root.clientWidth / cell));
    const rows = Math.max(1, Math.ceil(root.clientHeight / cell));
    if (canvas.width !== cols || canvas.height !== rows || !image) {
      canvas.width = cols;
      canvas.height = rows;
      image = new ImageData(cols, rows);
    }
    draw();
  };

  const tick = (now: number) => {
    // Time runs continuously (capped so a long pause doesn't jump);
    // the canvas only redraws `fps` times per second.
    const delta = lastTick > 0 ? Math.min(100, now - lastTick) : 0;
    lastTick = now;
    time.current += (delta / 1000) * speed;
    if (now - lastDraw >= interval) {
      lastDraw = now;
      draw();
    }
    frame = requestAnimationFrame(tick);
  };

  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();
  if (isRunning) {
    frame = requestAnimationFrame(tick);
  }
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
  };
}

export default function PixelFire({
  cellSize = 9.5,
  fps = 23,
  speed = 1,
  palette = DEFAULT_PALETTE,
  height = 0.55,
  staticTime = 3,
  className,
  children,
}: PixelFireProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timeRef = useRef(staticTime);
  const isStatic = useStaticMotion();
  const isOnScreen = useOnScreen(rootRef);
  const paletteKey = palette.join("|");

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (isStatic) {
      timeRef.current = staticTime;
    }
    const stop =
      root && canvas
        ? startFire({
            canvas,
            cellSize,
            // Parsed here, not during render: needs a DOM canvas (SSR-safe).
            colors: parsePalette(paletteKey.split("|")),
            fps,
            height,
            isRunning: !isStatic && isOnScreen,
            root,
            speed,
            time: timeRef,
          })
        : null;
    return () => {
      stop?.();
    };
  }, [
    cellSize,
    fps,
    speed,
    paletteKey,
    height,
    staticTime,
    isStatic,
    isOnScreen,
  ]);

  return (
    <div className={cn("relative overflow-hidden", className)} ref={rootRef}>
      <canvas
        aria-hidden
        className="pointer-events-none absolute inset-0 size-full [image-rendering:pixelated]"
        ref={canvasRef}
      />
      <div className="relative">{children}</div>
    </div>
  );
}
