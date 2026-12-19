import { Minus, Plus } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/utils";

// Integer-step zoom (17 plan 1.2): the image only ever shows at whole-number
// scales, rendered with nearest-neighbour sampling. A pixel grid is drawn on
// a Canvas 2D overlay once the scale reaches `gridThreshold`. Scale changes
// are discrete by design, so there is no animation to stop.

export interface IntegerZoomProps {
  /** Image URL. */
  src: string;
  alt: string;
  /** Allowed scales; whole numbers, sorted ascending. Defaults to 1..16. */
  steps?: number[];
  /** Initial scale (uncontrolled). Snapped to the nearest step. */
  defaultScale?: number;
  /** Controlled scale. */
  scale?: number;
  onScaleChange?: (scale: number) => void;
  /** Draw the pixel grid at and above this scale. */
  gridThreshold?: number;
  showGrid?: boolean;
  gridColor?: string;
  label?: string;
  zoomInLabel?: string;
  zoomOutLabel?: string;
  formatScale?: (scale: number) => string;
  className?: string;
  /** Classes for the scrolling viewport (set its size here). */
  viewportClassName?: string;
}

const DEFAULT_STEPS = Array.from({ length: 16 }, (_, index) => index + 1);
const defaultFormat = (scale: number) => `${scale}×`;

function normaliseSteps(steps: number[] | undefined) {
  const clean = (steps ?? DEFAULT_STEPS)
    .map((step) => Math.round(step))
    .filter((step) => step >= 1);
  const unique = [...new Set(clean)].toSorted((a, b) => a - b);
  return unique.length > 0 ? unique : [1];
}

function nearestIndex(steps: number[], scale: number) {
  let best = 0;
  for (const [index, step] of steps.entries()) {
    if (Math.abs(step - scale) < Math.abs((steps[best] ?? 1) - scale)) {
      best = index;
    }
  }
  return best;
}

export function IntegerZoom({
  src,
  alt,
  steps,
  defaultScale = 1,
  scale,
  onScaleChange,
  gridThreshold = 6,
  showGrid = true,
  gridColor = "rgba(255, 255, 255, 0.22)",
  label = "Zoom",
  zoomInLabel = "Zoom in",
  zoomOutLabel = "Zoom out",
  formatScale = defaultFormat,
  className,
  viewportClassName,
}: IntegerZoomProps) {
  const scales = useMemo(() => normaliseSteps(steps), [steps]);
  const [innerIndex, setInnerIndex] = useState(() =>
    nearestIndex(scales, defaultScale)
  );
  const index =
    scale === undefined
      ? Math.min(innerIndex, scales.length - 1)
      : nearestIndex(scales, scale);
  const current = scales[index] ?? 1;

  const [natural, setNatural] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const anchorRef = useRef<{ x: number; y: number } | null>(null);
  const rangeId = useId();
  const outputId = useId();

  const setIndex = (next: number) => {
    const clamped = Math.max(0, Math.min(scales.length - 1, next));
    if (clamped === index) {
      return;
    }
    // Remember which image point sits at the viewport centre so the zoom
    // keeps it there.
    const viewport = viewportRef.current;
    const image = imageRef.current;
    if (viewport && image && natural) {
      const centreX =
        viewport.scrollLeft + viewport.clientWidth / 2 - image.offsetLeft;
      const centreY =
        viewport.scrollTop + viewport.clientHeight / 2 - image.offsetTop;
      anchorRef.current = {
        x: centreX / (natural.width * current),
        y: centreY / (natural.height * current),
      };
    }
    setInnerIndex(clamped);
    onScaleChange?.(scales[clamped] ?? 1);
  };

  const drawGrid = useCallback(() => {
    const canvas = canvasRef.current;
    const viewport = viewportRef.current;
    const image = imageRef.current;
    if (!canvas || !viewport || !image) {
      return;
    }
    const ratio = Math.max(1, Math.round(globalThis.devicePixelRatio || 1));
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    if (canvas.width !== width * ratio || canvas.height !== height * ratio) {
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!showGrid || !natural || current < gridThreshold) {
      return;
    }
    const left = image.offsetLeft - viewport.scrollLeft;
    const top = image.offsetTop - viewport.scrollTop;
    const right = left + natural.width * current;
    const bottom = top + natural.height * current;
    const firstColumn = Math.max(0, Math.ceil(-left / current));
    const lastColumn = Math.min(
      natural.width,
      Math.floor((width - left) / current)
    );
    const firstRow = Math.max(0, Math.ceil(-top / current));
    const lastRow = Math.min(
      natural.height,
      Math.floor((height - top) / current)
    );
    const clipTop = Math.max(0, top) * ratio;
    const clipBottom = Math.min(height, bottom) * ratio;
    const clipLeft = Math.max(0, left) * ratio;
    const clipRight = Math.min(width, right) * ratio;
    ctx.fillStyle = gridColor;
    for (let column = firstColumn; column <= lastColumn; column += 1) {
      const x = Math.round((left + column * current) * ratio);
      ctx.fillRect(x, clipTop, 1, clipBottom - clipTop);
    }
    for (let row = firstRow; row <= lastRow; row += 1) {
      const y = Math.round((top + row * current) * ratio);
      ctx.fillRect(clipLeft, y, clipRight - clipLeft, 1);
    }
  }, [current, gridColor, gridThreshold, natural, showGrid]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const image = imageRef.current;
    const anchor = anchorRef.current;
    if (viewport && image && natural && anchor) {
      viewport.scrollLeft =
        anchor.x * natural.width * current +
        image.offsetLeft -
        viewport.clientWidth / 2;
      viewport.scrollTop =
        anchor.y * natural.height * current +
        image.offsetTop -
        viewport.clientHeight / 2;
      anchorRef.current = null;
    }
    drawGrid();
  }, [current, drawGrid, natural]);

  useEffect(() => {
    const viewport = viewportRef.current;
    let frame = 0;
    const redraw = () => {
      if (frame === 0) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          drawGrid();
        });
      }
    };
    const observer = new ResizeObserver(redraw);
    if (viewport) {
      viewport.addEventListener("scroll", redraw, { passive: true });
      observer.observe(viewport);
    }
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener("scroll", redraw);
      observer.disconnect();
    };
  }, [drawGrid]);

  const buttonClass =
    "grid size-8 place-items-center rounded border border-neutral-600 text-neutral-100 hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-200 disabled:opacity-40 disabled:hover:bg-transparent";

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="relative">
        <div
          className={cn(
            "h-80 w-full overflow-auto rounded border border-neutral-800 bg-neutral-900",
            viewportClassName
          )}
          ref={viewportRef}
        >
          <div className="relative grid min-h-full w-max min-w-full place-items-center p-4">
            <img
              alt={alt}
              className="block max-w-none [image-rendering:pixelated]"
              decoding="async"
              draggable={false}
              height={natural ? natural.height * current : undefined}
              onLoad={(event) => {
                const { naturalWidth, naturalHeight } = event.currentTarget;
                setNatural({ width: naturalWidth, height: naturalHeight });
              }}
              ref={imageRef}
              src={src}
              width={natural ? natural.width * current : undefined}
            />
          </div>
        </div>
        <canvas
          aria-hidden
          className="pointer-events-none absolute top-px left-px"
          ref={canvasRef}
        />
      </div>
      <div className="flex items-center gap-3 text-sm text-neutral-200">
        <button
          aria-controls={outputId}
          aria-label={zoomOutLabel}
          className={buttonClass}
          disabled={index === 0}
          onClick={() => {
            setIndex(index - 1);
          }}
          type="button"
        >
          <Minus aria-hidden className="size-4" />
        </button>
        <label className="sr-only" htmlFor={rangeId}>
          {label}
        </label>
        <input
          aria-valuetext={formatScale(current)}
          className="w-48 accent-neutral-200"
          id={rangeId}
          max={scales.length - 1}
          min={0}
          onChange={(event) => {
            setIndex(Number(event.currentTarget.value));
          }}
          step={1}
          type="range"
          value={index}
        />
        <button
          aria-controls={outputId}
          aria-label={zoomInLabel}
          className={buttonClass}
          disabled={index === scales.length - 1}
          onClick={() => {
            setIndex(index + 1);
          }}
          type="button"
        >
          <Plus aria-hidden className="size-4" />
        </button>
        <output
          aria-live="polite"
          className="min-w-10 font-mono tabular-nums"
          htmlFor={rangeId}
          id={outputId}
        >
          {formatScale(current)}
        </output>
      </div>
    </div>
  );
}

export default IntegerZoom;
