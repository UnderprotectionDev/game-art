import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

gsap.registerPlugin(useGSAP, CustomEase);

/** Measured fill curve: cubic-bezier(0, 0, 0.2, 1). */
const FILL_EASE = CustomEase.create("swatchFillEase", "0,0,0.2,1");

export interface Swatch {
  value: string;
  /** Accessible name and default caption (e.g. a colour name). */
  label: string;
  /** Any CSS colour GSAP can interpolate (hex, rgb, hsl). */
  color: string;
}

/** Alpha masks of the same size: the shape, a fixed shadow and the outline. */
export interface SwatchLayers {
  fill: string;
  shadow?: string;
  outline?: string;
}

export interface SwatchFillProps {
  swatches: Swatch[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Radio group name; generated when omitted. */
  name?: string;
  /** Accessible group label. */
  legend?: string;
  /** Mask layers drawn on a pixelated canvas. Use `children` instead for SVG. */
  layers?: SwatchLayers;
  /** Integer display scale for `layers`. */
  scale?: number;
  /** Fixed shadow colour (independent of the swatch). */
  shadowColor?: string;
  /** Outline colour (independent of the swatch). */
  outlineColor?: string;
  /** Custom shape: paint with `var(--swatch-fill)`; it is tweened for you. */
  children?: ReactNode;
  /** Text under the shape; changes instantly with the selection. */
  caption?: (swatch: Swatch) => ReactNode;
  /** Fill transition, seconds. */
  duration?: number;
  /** Selection ring slide, seconds. */
  ringDuration?: number;
  className?: string;
}

interface MaskImages {
  fill: HTMLImageElement;
  shadow: HTMLImageElement | null;
  outline: HTMLImageElement | null;
}

async function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

async function loadMasks(layers: SwatchLayers): Promise<MaskImages> {
  const [fill, shadow, outline] = await Promise.all([
    loadImage(layers.fill),
    layers.shadow === undefined ? null : loadImage(layers.shadow),
    layers.outline === undefined ? null : loadImage(layers.outline),
  ]);
  return { fill, outline, shadow };
}

const defaultCaption = (swatch: Swatch): ReactNode => swatch.label;

function tint(
  ctx: CanvasRenderingContext2D,
  scratch: CanvasRenderingContext2D,
  mask: HTMLImageElement,
  color: string
) {
  const { width, height } = scratch.canvas;
  scratch.globalCompositeOperation = "source-over";
  scratch.clearRect(0, 0, width, height);
  scratch.fillStyle = color;
  scratch.fillRect(0, 0, width, height);
  scratch.globalCompositeOperation = "destination-in";
  scratch.drawImage(mask, 0, 0);
  ctx.drawImage(scratch.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
}

/** Layer 1 takes the swatch colour; the shadow and outline never change colour. */
function paintLayers(
  ctx: CanvasRenderingContext2D,
  scratch: CanvasRenderingContext2D,
  masks: MaskImages,
  [fillColor, shadowColor, outlineColor]: [string, string, string]
) {
  scratch.canvas.width = masks.fill.naturalWidth;
  scratch.canvas.height = masks.fill.naturalHeight;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  tint(ctx, scratch, masks.fill, fillColor);
  if (masks.shadow) {
    tint(ctx, scratch, masks.shadow, shadowColor);
  }
  if (masks.outline) {
    tint(ctx, scratch, masks.outline, outlineColor);
  }
}

function displaySize(masks: MaskImages | null, scale: number) {
  if (!masks) {
    return [0, 0] as const;
  }
  return [
    masks.fill.naturalWidth * scale,
    masks.fill.naturalHeight * scale,
  ] as const;
}

interface SlidingRingOptions {
  ringRef: RefObject<HTMLSpanElement | null>;
  dotRefs: RefObject<(HTMLLabelElement | null)[]>;
  scope: RefObject<HTMLDivElement | null>;
  selectedIndex: number;
  isStatic: boolean;
  ringDuration: number;
}

/** One ring element that slides to the selected dot (measured ~100 ms). */
function useSlidingRing({
  ringRef,
  dotRefs,
  scope,
  selectedIndex,
  isStatic,
  ringDuration,
}: SlidingRingOptions) {
  useGSAP(
    () => {
      const ring = ringRef.current;
      const dot = dotRefs.current[selectedIndex];
      if (!ring || !dot) {
        return;
      }
      const x = dot.offsetLeft;
      if (isStatic || ring.dataset.placed !== "true") {
        gsap.set(ring, { x });
        ring.dataset.placed = "true";
        return;
      }
      gsap.to(ring, {
        duration: ringDuration,
        ease: FILL_EASE,
        overwrite: true,
        x,
      });
    },
    { dependencies: [selectedIndex, isStatic, ringDuration, dotRefs], scope }
  );
}

export function SwatchFill({
  swatches,
  value,
  defaultValue,
  onValueChange,
  name,
  legend = "Colour",
  layers,
  scale = 8,
  shadowColor = "rgba(0, 0, 0, 0.14)",
  outlineColor = "#1c1b19",
  children,
  caption = defaultCaption,
  duration = 0.2,
  ringDuration = 0.1,
  className,
}: SwatchFillProps) {
  const isStatic = useStaticMotion();
  const generatedName = useId();
  const groupName = name ?? generatedName;
  const [innerValue, setInnerValue] = useState(
    defaultValue ?? swatches[0]?.value ?? ""
  );
  const selectedValue = value ?? innerValue;
  const selectedIndex = Math.max(
    0,
    swatches.findIndex((swatch) => swatch.value === selectedValue)
  );
  const selected = swatches[selectedIndex];
  const selectedColor = selected?.color ?? "transparent";

  const scope = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ringRef = useRef<HTMLSpanElement>(null);
  const dotRefs = useRef<(HTMLLabelElement | null)[]>([]);
  const scratchRef = useRef<CanvasRenderingContext2D | null>(null);
  const fill = useRef({ color: selectedColor });
  const hasPainted = useRef(false);
  const [masks, setMasks] = useState<MaskImages | null>(null);
  const pixelScale = Math.max(1, Math.round(scale));

  useEffect(() => {
    let isCurrent = true;
    const load = async () => {
      if (layers === undefined) {
        return;
      }
      const loaded = await loadMasks(layers);
      if (isCurrent) {
        setMasks(loaded);
      }
    };
    void load();
    return () => {
      isCurrent = false;
    };
  }, [layers]);

  const draw = useCallback(() => {
    const { color } = fill.current;
    scope.current?.style.setProperty("--swatch-fill", color);
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx || !masks) {
      return;
    }
    scratchRef.current ??= document.createElement("canvas").getContext("2d");
    if (scratchRef.current) {
      paintLayers(ctx, scratchRef.current, masks, [
        color,
        shadowColor,
        outlineColor,
      ]);
    }
  }, [masks, shadowColor, outlineColor]);

  useGSAP(
    () => {
      gsap.killTweensOf(fill.current);
      // First paint and static motion: jump straight to the colour.
      if (isStatic || !hasPainted.current) {
        fill.current.color = selectedColor;
        hasPainted.current = true;
        draw();
        return;
      }
      gsap.to(fill.current, {
        color: selectedColor,
        duration,
        ease: FILL_EASE,
        onUpdate: draw,
      });
    },
    { dependencies: [selectedColor, isStatic, draw, duration], scope }
  );

  useSlidingRing({
    dotRefs,
    isStatic,
    ringDuration,
    ringRef,
    scope,
    selectedIndex,
  });

  const select = (next: string) => {
    if (value === undefined) {
      setInnerValue(next);
    }
    onValueChange?.(next);
  };

  const [width, height] = displaySize(masks, pixelScale);

  return (
    <div className={cn("inline-flex flex-col gap-3", className)} ref={scope}>
      {layers === undefined ? (
        children
      ) : (
        <canvas
          aria-hidden="true"
          className="block [image-rendering:pixelated]"
          height={height}
          ref={canvasRef}
          style={{ height, width }}
          width={width}
        />
      )}
      {selected === undefined ? null : (
        <div className="text-sm">{caption(selected)}</div>
      )}
      <fieldset className="relative flex gap-2">
        <legend className="sr-only">{legend}</legend>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 size-7 border-2 border-current"
          ref={ringRef}
        />
        {swatches.map((swatch, index) => (
          <label
            className="relative grid size-7 cursor-pointer place-items-center"
            key={swatch.value}
            ref={(node) => {
              dotRefs.current[index] = node;
            }}
          >
            <input
              checked={swatch.value === selectedValue}
              className="peer sr-only"
              name={groupName}
              onChange={() => {
                select(swatch.value);
              }}
              type="radio"
              value={swatch.value}
            />
            <span className="sr-only">{swatch.label}</span>
            <span
              aria-hidden="true"
              className="size-4 outline-offset-4 peer-focus-visible:outline-2 peer-focus-visible:outline-current"
              style={{ backgroundColor: swatch.color }}
            />
          </label>
        ))}
      </fieldset>
    </div>
  );
}

export default SwatchFill;
