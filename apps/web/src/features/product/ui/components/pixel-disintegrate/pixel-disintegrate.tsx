import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

import { buildTiles, drawFrame } from "./tiles";
import type { DisintegrateOrigin } from "./tiles";

gsap.registerPlugin(useGSAP);

export type { DisintegrateOrigin } from "./tiles";

export interface PixelDisintegrateProps {
  /** Image URL (same-origin or data URL so transparent tiles can be skipped). */
  src: string;
  alt: string;
  /** Integer display scale: one source pixel becomes `scale` CSS pixels. */
  scale?: number;
  /** Tile edge in source pixels. */
  tileSize?: number;
  /** Share of tiles that break off, 0–1. */
  amount?: number;
  /** Where breaking starts; tiles near it go first and most often. */
  origin?: DisintegrateOrigin;
  /** Controlled state: true breaks the tiles off, false brings them back. */
  active?: boolean;
  /** "hover" also breaks on pointer enter and reassembles on leave. */
  trigger?: "hover" | "none";
  /** Seconds for the break-off. */
  duration?: number;
  /** Seconds for the reassembly (ease-out, ~0.4 s time constant at 1.2 s). */
  returnDuration?: number;
  /** Fall distance as a share of the image height. */
  distance?: number;
  /** Discrete frames per animation (stepped motion). */
  steps?: number;
  seed?: number;
  className?: string;
}

const NO_PAD = { bottom: 0, side: 0, top: 0 };

interface LoadedImage {
  src: string;
  image: HTMLImageElement;
}

function useLoadedImage(src: string) {
  const [loaded, setLoaded] = useState<LoadedImage | null>(null);
  useEffect(() => {
    let isCurrent = true;
    const image = new Image();
    image.addEventListener("load", () => {
      if (isCurrent) {
        setLoaded({ image, src });
      }
    });
    image.src = src;
    return () => {
      isCurrent = false;
    };
  }, [src]);
  return loaded?.src === src ? loaded.image : null;
}

function useHover(isEnabled: boolean) {
  const [isHovered, setIsHovered] = useState(false);
  const handlers = isEnabled
    ? {
        onPointerEnter: () => {
          setIsHovered(true);
        },
        onPointerLeave: () => {
          setIsHovered(false);
        },
      }
    : {};
  return [isEnabled && isHovered, handlers] as const;
}

export function PixelDisintegrate({
  src,
  alt,
  scale = 8,
  tileSize = 2,
  amount = 0.5,
  origin = "right",
  active,
  trigger = "none",
  duration = 1.2,
  returnDuration = 1.2,
  distance = 0.75,
  steps = 24,
  seed = 7,
  className,
}: PixelDisintegrateProps) {
  const isStatic = useStaticMotion();
  const scope = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progress = useRef({ value: 0 });
  const [isHovered, hoverHandlers] = useHover(trigger === "hover");
  const pixelScale = Math.max(1, Math.round(scale));

  const image = useLoadedImage(src);

  const model = useMemo(
    () =>
      image
        ? buildTiles(image, {
            amount,
            distance,
            origin,
            seed,
            tileSize: Math.max(1, Math.round(tileSize)),
          })
        : null,
    [image, amount, distance, origin, seed, tileSize]
  );

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !model) {
      return;
    }
    const quantized =
      steps > 0
        ? Math.round(progress.current.value * steps) / steps
        : progress.current.value;
    drawFrame(canvas, model, pixelScale, quantized);
  }, [model, pixelScale, steps]);

  const isActive = active ?? false;
  const shouldBreak = isActive || isHovered;

  useGSAP(
    () => {
      if (!model) {
        return;
      }
      const target = shouldBreak ? 1 : 0;
      gsap.killTweensOf(progress.current);
      if (isStatic) {
        progress.current.value = target;
        draw();
        return;
      }
      const remaining = Math.abs(target - progress.current.value);
      if (remaining === 0) {
        draw();
        return;
      }
      gsap.to(progress.current, {
        duration: (shouldBreak ? duration : returnDuration) * remaining,
        ease: shouldBreak ? "none" : "power3.out",
        onUpdate: draw,
        value: target,
      });
    },
    {
      dependencies: [
        shouldBreak,
        isStatic,
        model,
        draw,
        duration,
        returnDuration,
      ],
      scope,
    }
  );

  const width = (model?.width ?? 0) * pixelScale;
  const height = (model?.height ?? 0) * pixelScale;
  const pad = model?.pad ?? NO_PAD;
  return (
    <div
      className={cn("relative inline-block", className)}
      ref={scope}
      style={{ height, width }}
      {...hoverHandlers}
    >
      <img alt={alt} className="sr-only" src={src} />
      <canvas
        aria-hidden="true"
        className="pointer-events-none absolute [image-rendering:pixelated]"
        height={height + (pad.top + pad.bottom) * pixelScale}
        ref={canvasRef}
        style={{
          left: -pad.side * pixelScale,
          top: -pad.top * pixelScale,
        }}
        width={width + pad.side * 2 * pixelScale}
      />
    </div>
  );
}

export default PixelDisintegrate;
