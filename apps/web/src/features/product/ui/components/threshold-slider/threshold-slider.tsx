import { useEffect, useId, useRef, useState } from "react";
import type { RefObject } from "react";

import { cn } from "@/lib/utils";

// Threshold slider (17 plan 1.2): a native range applies a luminance or
// alpha cutoff to an image on Canvas 2D while it moves. Redraws are input
// driven and coalesced to one per frame, so there is no idle loop.

export type ThresholdMode = "luminance" | "alpha";

export interface ThresholdSliderProps {
  /** Image URL (same-origin or CORS-enabled, pixels are read). */
  src: string;
  alt: string;
  /** luminance: 1-bit two-colour result; alpha: hard transparency cut. */
  mode?: ThresholdMode;
  defaultValue?: number;
  value?: number;
  onValueChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  unit?: string;
  formatValue?: (value: number, unit: string) => string;
  /** Whole-number display scale. */
  scale?: number;
  /** Colours for the luminance result (above / below the cutoff). */
  lightColor?: string;
  darkColor?: string;
  /** Show the source image next to the result. */
  showSource?: boolean;
  sourceLabel?: string;
  resultLabel?: string;
  /** Shown when the image cannot be loaded or read. */
  errorLabel?: string;
  className?: string;
}

const defaultFormat = (value: number, unit: string) => `${value}${unit}`;

function parseColor(color: string): [number, number, number] {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return [0, 0, 0];
  }
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

function applyThreshold(
  source: ImageData,
  target: ImageData,
  mode: ThresholdMode,
  cutoff: number,
  light: [number, number, number],
  dark: [number, number, number]
) {
  const from = source.data;
  const to = target.data;
  for (let offset = 0; offset < from.length; offset += 4) {
    const r = from.at(offset) ?? 0;
    const g = from.at(offset + 1) ?? 0;
    const b = from.at(offset + 2) ?? 0;
    const a = from.at(offset + 3) ?? 0;
    if (mode === "alpha") {
      to[offset] = r;
      to[offset + 1] = g;
      to[offset + 2] = b;
      to[offset + 3] = a >= cutoff ? 255 : 0;
      continue;
    }
    // Rec. 709 luma; fully transparent pixels stay transparent.
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const [cr, cg, cb] = luma >= cutoff ? light : dark;
    to[offset] = cr;
    to[offset + 1] = cg;
    to[offset + 2] = cb;
    to[offset + 3] = a === 0 ? 0 : 255;
  }
}

const CHECKER =
  "bg-[repeating-conic-gradient(#3f3f46_0%_25%,#27272a_0%_50%)] bg-size-[16px_16px]";

/** Redraws the result, at most once per frame while the range moves. */
function useThresholdCanvas(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  pixels: ImageData | null,
  mode: ThresholdMode,
  cutoff: number,
  lightColor: string,
  darkColor: string
) {
  useEffect(() => {
    const canvas = canvasRef.current;
    let frame = 0;
    if (canvas && pixels) {
      frame = requestAnimationFrame(() => {
        if (canvas.width !== pixels.width || canvas.height !== pixels.height) {
          canvas.width = pixels.width;
          canvas.height = pixels.height;
        }
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          return;
        }
        const output = ctx.createImageData(pixels.width, pixels.height);
        applyThreshold(
          pixels,
          output,
          mode,
          cutoff,
          parseColor(lightColor),
          parseColor(darkColor)
        );
        ctx.putImageData(output, 0, 0);
      });
    }
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [canvasRef, cutoff, darkColor, lightColor, mode, pixels]);
}

/** Reads the pixels of `src` once per image. */
function useImagePixels(src: string) {
  const [pixels, setPixels] = useState<ImageData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.addEventListener("load", () => {
      if (cancelled) {
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        setFailed(true);
        return;
      }
      ctx.drawImage(image, 0, 0);
      try {
        setPixels(ctx.getImageData(0, 0, canvas.width, canvas.height));
        setFailed(false);
      } catch {
        // Tainted canvas: the image is cross-origin without CORS.
        setFailed(true);
      }
    });
    image.addEventListener("error", () => {
      if (!cancelled) {
        setFailed(true);
      }
    });
    image.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);

  return { pixels, failed };
}

/** Range settings with their defaults. */
function rangeSettings({
  min = 0,
  max = 255,
  step = 1,
  label = "Threshold",
  unit = "",
  formatValue = defaultFormat,
}: ThresholdSliderProps) {
  return { min, max, step, label, unit, formatValue };
}

export function ThresholdSlider(props: ThresholdSliderProps) {
  const { min, max, step, label, unit, formatValue } = rangeSettings(props);
  const {
    src,
    alt,
    mode = "luminance",
    defaultValue = 128,
    value,
    onValueChange,
    scale = 4,
    lightColor = "#f5f5f5",
    darkColor = "#171717",
    showSource = true,
    sourceLabel = "Source",
    resultLabel = "Result",
    errorLabel = "The image could not be read.",
    className,
  } = props;
  const [innerValue, setInnerValue] = useState(defaultValue);
  const current = Math.min(max, Math.max(min, value ?? innerValue));
  const { pixels, failed } = useImagePixels(src);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rangeId = useId();
  const zoom = Math.max(1, Math.round(scale));

  useThresholdCanvas(canvasRef, pixels, mode, current, lightColor, darkColor);

  const size = pixels
    ? { width: pixels.width * zoom, height: pixels.height * zoom }
    : undefined;

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="flex flex-wrap items-start gap-6">
        {showSource ? (
          <figure className="flex flex-col gap-2">
            <img
              alt={alt}
              className={cn(
                "block max-w-none [image-rendering:pixelated]",
                CHECKER
              )}
              height={size?.height}
              src={src}
              width={size?.width}
            />
            <figcaption className="text-xs text-neutral-400">
              {sourceLabel}
            </figcaption>
          </figure>
        ) : null}
        <figure className="flex flex-col gap-2">
          <canvas
            className={cn("block [image-rendering:pixelated]", CHECKER)}
            ref={canvasRef}
            style={size}
            aria-hidden
          />
          <span className="sr-only">{`${alt}, ${label.toLowerCase()} ${formatValue(current, unit)}`}</span>
          <figcaption className="text-xs text-neutral-400">
            {resultLabel}
          </figcaption>
        </figure>
      </div>
      {failed ? (
        <output className="text-sm text-neutral-400">{errorLabel}</output>
      ) : null}
      <div className="flex items-center gap-3 text-sm text-neutral-200">
        <label htmlFor={rangeId}>{label}</label>
        <input
          aria-valuetext={formatValue(current, unit)}
          className="w-56 accent-neutral-200"
          id={rangeId}
          max={max}
          min={min}
          onChange={(event) => {
            const next = Number(event.currentTarget.value);
            setInnerValue(next);
            onValueChange?.(next);
          }}
          step={step}
          type="range"
          value={current}
        />
        <output className="min-w-12 font-mono tabular-nums" htmlFor={rangeId}>
          {formatValue(current, unit)}
        </output>
      </div>
    </div>
  );
}

export default ThresholdSlider;
