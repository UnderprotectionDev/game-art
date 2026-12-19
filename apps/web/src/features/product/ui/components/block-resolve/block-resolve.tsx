import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { useCallback, useEffect, useRef, useState } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

import type { BlockResolveImage, BlockResolveMode } from "./resolve";
import { cellForStep, loadPixels, renderLevel } from "./resolve";
import { useOnScreen } from "./use-on-screen";

gsap.registerPlugin(useGSAP);

export type { BlockResolveImage, BlockResolveMode } from "./resolve";

export interface BlockResolveProps {
  /** Image URL, or an already drawn canvas / image / bitmap. */
  image: BlockResolveImage;
  /** Accessible description of the image. */
  alt: string;
  /** Number of counter steps (measured reference: 30). */
  steps?: number;
  /** Total resolve time in seconds (measured reference: ~1.65 s). */
  duration?: number;
  /** Integer display scale (CSS pixels per source pixel). */
  scale?: number;
  /** Coarsest cell in source pixels. Defaults to a quarter of the short side. */
  startCell?: number;
  /** GSAP ease that maps the linear counter to cell size (ease-out). */
  ease?: string;
  /** "mosaic" averages each block; "dither" adds an ordered Bayer pattern. */
  mode?: BlockResolveMode;
  /** True plays from step 0 (once on screen). False shows the finished image. */
  playing?: boolean;
  /** Change to replay from step 0 while `playing` stays true. */
  replayKey?: number | string;
  /** Label under the image; `step === total` means finished. */
  formatLabel?: (step: number, total: number) => string;
  /** Thin stepped progress line under the image. */
  showProgress?: boolean;
  onComplete?: () => void;
  className?: string;
}

const defaultFormatLabel = (step: number, total: number) =>
  step >= total ? `Done ${total}/${total}` : `Step ${step}/${total}`;

export default function BlockResolve({
  image,
  alt,
  steps = 30,
  duration = 1.65,
  scale = 8,
  startCell,
  ease = "power1.out",
  mode = "mosaic",
  playing = true,
  replayKey,
  formatLabel = defaultFormatLabel,
  showProgress = true,
  onComplete,
  className,
}: BlockResolveProps) {
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const outRef = useRef<ImageData | null>(null);
  const tweenRef = useRef<gsap.core.Tween | null>(null);
  const onCompleteRef = useRef(onComplete);
  const [pixels, setPixels] = useState<ImageData | null>(null);
  const [step, setStep] = useState(steps);
  const isStatic = useStaticMotion();
  const isOnScreen = useOnScreen(rootRef);
  const isOnScreenRef = useRef(isOnScreen);
  const totalSteps = Math.max(2, Math.round(steps));
  const displayScale = Math.max(1, Math.round(scale));

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    let isCancelled = false;
    loadPixels(image)
      .then((loaded) => {
        if (!isCancelled) {
          setPixels(loaded);
        }
        return loaded;
      })
      .catch(() => {
        if (!isCancelled) {
          setPixels(null);
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [image]);

  const draw = useCallback(
    (nextStep: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!pixels || !ctx) {
        return;
      }
      if (
        !outRef.current ||
        outRef.current.width !== pixels.width ||
        outRef.current.height !== pixels.height
      ) {
        outRef.current = new ImageData(pixels.width, pixels.height);
      }
      const coarse =
        startCell ??
        Math.max(2, Math.floor(Math.min(pixels.width, pixels.height) / 4));
      const easeFn = gsap.parseEase(ease) ?? ((value: number) => value);
      const finished = nextStep >= totalSteps;
      const cell = finished
        ? 1
        : cellForStep(nextStep, totalSteps, coarse, easeFn);
      const progress = finished ? 1 : nextStep / totalSteps;
      renderLevel(pixels, outRef.current, cell, mode, progress);
      ctx.putImageData(outRef.current, 0, 0);
    },
    [pixels, startCell, ease, totalSteps, mode]
  );

  useGSAP(
    () => {
      if (!pixels) {
        return;
      }
      if (isStatic || !playing) {
        tweenRef.current = null;
        setStep(totalSteps);
        draw(totalSteps);
        return;
      }
      const counter = { value: 0 };
      let shown = -1;
      const show = () => {
        const next = Math.min(totalSteps, Math.floor(counter.value));
        if (next !== shown) {
          shown = next;
          setStep(next);
          draw(next);
        }
      };
      show();
      // Linear counter: one step every duration/steps seconds.
      tweenRef.current = gsap.to(counter, {
        duration,
        ease: "none",
        onComplete: () => {
          onCompleteRef.current?.();
        },
        onUpdate: show,
        paused: !isOnScreenRef.current,
        value: totalSteps,
      });
    },
    {
      dependencies: [
        pixels,
        isStatic,
        playing,
        replayKey,
        duration,
        totalSteps,
        draw,
      ],
      revertOnUpdate: true,
      scope: rootRef,
    }
  );

  // Play only while visible; pause off-screen or in a hidden tab.
  useEffect(() => {
    isOnScreenRef.current = isOnScreen;
    const tween = tweenRef.current;
    if (!tween) {
      return;
    }
    if (isOnScreen) {
      tween.play();
    } else {
      tween.pause();
    }
  }, [isOnScreen]);

  const isRunning = !isStatic && playing && step < totalSteps;
  const width = pixels?.width ?? 0;
  const height = pixels?.height ?? 0;

  return (
    <figure
      aria-busy={isRunning}
      className={cn("inline-flex flex-col gap-2", className)}
      ref={rootRef}
    >
      <span className="sr-only">{alt}</span>
      <canvas
        aria-hidden
        className="block bg-neutral-900 [image-rendering:pixelated]"
        height={height || 1}
        ref={canvasRef}
        style={{
          height: height * displayScale || undefined,
          width: width * displayScale || undefined,
        }}
        width={width || 1}
      />
      {showProgress ? (
        <div aria-hidden className="h-0.5 w-full bg-neutral-800">
          <div
            className="h-full origin-left bg-neutral-300"
            style={{ transform: `scaleX(${step / totalSteps})` }}
          />
        </div>
      ) : null}
      <figcaption className="font-mono text-xs text-neutral-400 tabular-nums">
        {formatLabel(step, totalSteps)}
      </figcaption>
    </figure>
  );
}
