import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

import { drawDots, sampleLogo } from "./loader-dots";
import type { LogoDots } from "./loader-dots";

// Page loader (17 plan 1.2). Boot log lines, a logo assembled from dots on
// Canvas 2D and a counter, all driven by REAL progress: the `progress` prop
// (0..1) or the settled share of `track` (promises or image URLs) or, with
// neither, the document load event. The displayed value chases the real one
// with a GSAP tween and never runs ahead of it. Skip and completion call
// `onDone`. With the global stop or reduced motion the display equals the
// real value, the logo is assembled and there is no exit animation.

export type LoaderDoneReason = "complete" | "skipped";

export interface LoaderProps {
  /** Logo image URL; its opaque pixels become dots. */
  logoSrc: string;
  /** Accessible name of the progress indicator. */
  label?: string;
  /** Boot log lines, revealed as progress passes each line's share. */
  lines?: string[];
  /** Controlled progress, 0..1. Takes precedence over `track`. */
  progress?: number;
  /** Promises or image URLs to track; progress = settled / total. */
  track?: (Promise<unknown> | string)[];
  onDone?: (reason: LoaderDoneReason) => void;
  skipLabel?: string;
  /** Hide the Skip button. */
  hideSkip?: boolean;
  /** Dot colour; defaults to each logo pixel's own colour. */
  dotColor?: string;
  /** CSS pixels per logo pixel (whole number). */
  dotPitch?: number;
  /** Seconds the counter takes to catch up with a progress jump. */
  chaseDuration?: number;
  /** Milliseconds to hold the finished state before exiting. */
  holdMs?: number;
  formatCounter?: (progress: number) => string;
  /** Cover the viewport (default) or fill the parent. */
  fullscreen?: boolean;
  className?: string;
}

const defaultCounter = (progress: number) =>
  `${String(Math.floor(progress * 100)).padStart(3, "0")}%`;

function clamp01(value: number) {
  return Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
}

async function settle(item: Promise<unknown> | string) {
  try {
    if (typeof item === "string") {
      const image = new Image();
      image.src = item;
      await image.decode();
    } else {
      await item;
    }
  } catch {
    // A failed asset still counts as settled so the loader cannot hang.
  }
}

const subscribeLoad = (onChange: () => void) => {
  window.addEventListener("load", onChange);
  return () => {
    window.removeEventListener("load", onChange);
  };
};
const isDocumentLoaded = () => document.readyState === "complete";
const serverNotLoaded = () => false;

/** Real progress from `progress`, `track` or the document load event. */
function useRealProgress(
  progress: number | undefined,
  track: LoaderProps["track"]
) {
  const [settled, setSettled] = useState<{
    track: LoaderProps["track"];
    count: number;
  }>({
    track,
    count: 0,
  });
  const documentLoaded = useSyncExternalStore(
    subscribeLoad,
    isDocumentLoaded,
    serverNotLoaded
  );
  useEffect(() => {
    let cancelled = false;
    let count = 0;
    const onSettled = () => {
      count += 1;
      if (!cancelled) {
        setSettled({ track, count });
      }
    };
    if (progress === undefined && track) {
      for (const item of track) {
        void settle(item).then(onSettled);
      }
    }
    return () => {
      cancelled = true;
    };
  }, [progress, track]);

  if (progress !== undefined) {
    return clamp01(progress);
  }
  if (!track) {
    return documentLoaded ? 1 : 0;
  }
  if (track.length === 0) {
    return 1;
  }
  return settled.track === track ? settled.count / track.length : 0;
}

const NO_LINES: string[] = [];

export function Loader({
  logoSrc,
  label = "Loading",
  lines = NO_LINES,
  progress,
  track,
  onDone,
  skipLabel = "Skip",
  hideSkip = false,
  dotColor,
  dotPitch = 4,
  chaseDuration = 0.8,
  holdMs = 400,
  formatCounter = defaultCounter,
  fullscreen = true,
  className,
}: LoaderProps) {
  const isStatic = useStaticMotion();
  const real = useRealProgress(progress, track);
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const displayRef = useRef({ value: 0 });
  const chaseRef = useRef<gsap.core.Timeline | null>(null);
  const onDoneRef = useRef(onDone);
  const doneRef = useRef(false);
  const [dots, setDots] = useState<LogoDots | null>(null);
  // Displayed progress in whole percent steps (the counter is stepped).
  const [shown, setShown] = useState(0);
  const [exit, setExit] = useState<LoaderDoneReason | null>(null);
  const [isGone, setIsGone] = useState(false);
  const pitch = Math.max(1, Math.round(dotPitch));

  useEffect(() => {
    onDoneRef.current = onDone;
  });

  // Sample the logo into dots and size the canvas.
  useEffect(() => {
    let cancelled = false;
    const prepare = async () => {
      const sampled = await sampleLogo(logoSrc, pitch);
      const canvas = canvasRef.current;
      if (cancelled || !sampled || !canvas) {
        return;
      }
      const ratio = Math.max(1, Math.round(globalThis.devicePixelRatio || 1));
      canvas.width = sampled.width * ratio;
      canvas.height = sampled.height * ratio;
      canvas.style.width = `${sampled.width}px`;
      canvas.style.height = `${sampled.height}px`;
      setDots(sampled);
    };
    void prepare();
    return () => {
      cancelled = true;
    };
  }, [logoSrc, pitch]);

  // Chase the real progress; the display never runs ahead of it.
  useGSAP(
    () => {
      if (exit) {
        return;
      }
      const state = displayRef.current;
      const draw = () => {
        if (dots && canvasRef.current) {
          drawDots(
            canvasRef.current,
            dots,
            isStatic ? 1 : state.value,
            dotColor
          );
        }
        setShown(Math.floor(state.value * 100) / 100);
      };
      chaseRef.current?.kill();
      if (isStatic) {
        state.value = real;
        draw();
        if (real >= 1) {
          setExit("complete");
        }
        return;
      }
      draw();
      const chase = gsap.timeline();
      chase.to(state, {
        value: real,
        duration: Math.max(0.05, chaseDuration * Math.abs(real - state.value)),
        ease: "power2.out",
        onUpdate: draw,
      });
      if (real >= 1) {
        // Hold the finished state, then exit.
        chase.to(
          {},
          {
            duration: holdMs / 1000,
            onComplete: () => {
              setExit("complete");
            },
          }
        );
      }
      chaseRef.current = chase;
    },
    { dependencies: [real, isStatic, dotColor, dots, exit], scope: rootRef }
  );

  // Exit: a stepped fade, or none when motion is static.
  useGSAP(
    () => {
      if (!exit) {
        return;
      }
      const done = () => {
        if (doneRef.current) {
          return;
        }
        doneRef.current = true;
        setIsGone(true);
        onDoneRef.current?.(exit);
      };
      if (isStatic || !rootRef.current) {
        done();
        return;
      }
      gsap.to(rootRef.current, {
        autoAlpha: 0,
        duration: 0.32,
        ease: "steps(4)",
        onComplete: done,
      });
    },
    { dependencies: [exit, isStatic], scope: rootRef }
  );

  if (isGone) {
    return null;
  }

  const visibleLines =
    lines.length === 0
      ? 0
      : Math.min(lines.length, Math.floor(shown * lines.length) + 1);

  return (
    <div
      className={cn(
        "z-50 flex flex-col items-center justify-center gap-6 overflow-hidden bg-neutral-950 p-6 text-neutral-200",
        fullscreen ? "fixed inset-0" : "relative size-full",
        className
      )}
      ref={rootRef}
    >
      <canvas
        aria-hidden
        className="block max-w-full [image-rendering:pixelated]"
        ref={canvasRef}
      />
      <progress
        aria-label={label}
        className="sr-only"
        max={100}
        value={Math.round(shown * 100)}
      />
      <div aria-hidden className="font-mono text-4xl tabular-nums">
        {formatCounter(shown)}
      </div>
      {lines.length > 0 ? (
        <ol
          aria-hidden
          className="w-full max-w-md font-mono text-xs leading-relaxed text-neutral-500"
        >
          {lines.slice(0, visibleLines).map((line, index) => (
            <li
              className={
                index === visibleLines - 1 ? "text-neutral-100" : undefined
              }
              key={`${index}-${line}`}
            >
              {line}
            </li>
          ))}
        </ol>
      ) : null}
      {hideSkip ? null : (
        <button
          className="absolute right-4 bottom-4 rounded border border-neutral-600 px-3 py-1 text-sm hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-200"
          disabled={exit !== null}
          onClick={() => {
            setExit("skipped");
          }}
          type="button"
        >
          {skipLabel}
        </button>
      )}
    </div>
  );
}

export default Loader;
