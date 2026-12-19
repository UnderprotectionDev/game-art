import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

// Idea port of the GSAP demo "Shader on scroll"
// (https://demos.gsap.com/demo/shader-on-scroll) without WebGL.
// Kept from the demo: one canvas per frame drawn from gsap.ticker, and a
// single page ScrollTrigger that feeds clamped scroll velocity into a proxy
// that tweens back to 0 (0.8s, sine.inOut, overwrite: true).
// Canvas 2D instead of the shader: each frame crosses from `from` to `to`
// through an ordered (Bayer 4×4) dither, quantized to `steps` levels by its
// scroll position; velocity strength pixelates and splits channels in
// integer steps.

gsap.registerPlugin(useGSAP, ScrollTrigger);

export interface ShaderOnScrollFrame {
  from: string;
  to: string;
  /** Text alternative for the frame (describes the end image). */
  alt?: string;
}

export interface ShaderOnScrollProps {
  frames: ShaderOnScrollFrame[];
  /** Canvas width in image pixels; height follows the 16:9 frame. */
  resolution?: number;
  /** Discrete transition levels between the two images (1–16). */
  steps?: number;
  /** Largest pixel block at full scroll velocity. */
  maxBlock?: number;
  className?: string;
  frameClassName?: string;
}

const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

interface FrameState {
  canvas: HTMLCanvasElement;
  from: ImageData | null;
  to: ImageData | null;
  progress: number;
  visible: boolean;
  lastKey: string;
}

async function loadPixels(
  src: string,
  width: number,
  height: number
): Promise<ImageData | null> {
  const image = new Image();
  image.src = src;
  try {
    await image.decode();
  } catch {
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  // "cover" mapping to preserve aspect ratio (as in the demo's vertex shader)
  const scale = Math.max(
    width / image.naturalWidth,
    height / image.naturalHeight
  );
  const drawW = image.naturalWidth * scale;
  const drawH = image.naturalHeight * scale;
  ctx.drawImage(
    image,
    Math.round((width - drawW) / 2),
    Math.round((height - drawH) / 2),
    Math.round(drawW),
    Math.round(drawH)
  );
  return ctx.getImageData(0, 0, width, height);
}

function renderFrame(
  frame: FrameState,
  level: number,
  block: number,
  shift: number
) {
  const { from, to, canvas } = frame;
  const ctx = canvas.getContext("2d");
  if (!from || !to || !ctx) {
    return;
  }
  const { width, height } = canvas;
  const out = ctx.createImageData(width, height);
  const src = [from.data, to.data];
  const dst = out.data;
  const clampX = (x: number) => Math.min(width - 1, Math.max(0, x));
  for (let y = 0; y < height; y += 1) {
    const by = y - (y % block);
    for (let x = 0; x < width; x += 1) {
      const bx = x - (x % block);
      // Bayer threshold per output cell: `level` of 16 cells show `to`.
      const cell =
        (BAYER_4[((by / block) % 4) * 4 + ((bx / block) % 4)] ?? 0) < level;
      const data = src[cell ? 1 : 0] ?? from.data;
      const row = by * width;
      const o = (y * width + x) * 4;
      dst[o] = data[(row + clampX(bx + shift)) * 4] ?? 0;
      dst[o + 1] = data[(row + bx) * 4 + 1] ?? 0;
      dst[o + 2] = data[(row + clampX(bx - shift)) * 4 + 2] ?? 0;
      dst[o + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
}

export function ShaderOnScroll({
  frames,
  resolution = 160,
  steps = 8,
  maxBlock = 6,
  className,
  frameClassName,
}: ShaderOnScrollProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const isStatic = useStaticMotion();

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) {
        return null;
      }
      const width = Math.max(16, Math.round(resolution));
      const height = Math.max(9, Math.round((width * 9) / 16));
      const levels = gsap.utils.clamp(1, 16, Math.round(steps));
      const frameEls = gsap.utils.toArray<HTMLElement>("[data-frame]", root);
      let isAlive = true;

      const states: FrameState[] = frameEls.flatMap((frameEl, index) => {
        const canvas = frameEl.querySelector("canvas");
        const frame = frames[index];
        if (canvas === null || frame === undefined) {
          return [];
        }
        canvas.width = width;
        canvas.height = height;
        const state: FrameState = {
          canvas,
          from: null,
          to: null,
          progress: isStatic ? 1 : 0,
          visible: isStatic,
          lastKey: "",
        };
        const load = async () => {
          const [fromPixels, toPixels] = await Promise.all([
            loadPixels(frame.from, width, height),
            loadPixels(frame.to, width, height),
          ]);
          if (!isAlive) {
            return;
          }
          state.from = fromPixels;
          state.to = toPixels;
          state.lastKey = "";
          if (isStatic) {
            renderFrame(state, 16, 1, 0);
          }
        };
        void load();
        if (!isStatic) {
          // Frame enters at the bottom and leaves at the top; the middle half
          // of that range carries the transition.
          ScrollTrigger.create({
            trigger: frameEl,
            start: "top bottom",
            end: "bottom top",
            onToggle: (self) => {
              state.visible = self.isActive;
            },
            onUpdate: (self) => {
              state.progress = gsap.utils.clamp(
                0,
                1,
                (self.progress - 0.25) / 0.5
              );
            },
            onRefresh: (self) => {
              state.visible = self.isActive;
              state.progress = gsap.utils.clamp(
                0,
                1,
                (self.progress - 0.25) / 0.5
              );
            },
          });
        }
        return [state];
      });

      if (isStatic) {
        return () => {
          isAlive = false;
        };
      }

      // Shared velocity proxy for all canvases
      // v = signed, s = strength (0..1)
      const velocityProxy = { v: 0, s: 0 };
      const clamp = gsap.utils.clamp(-2000, 2000);

      // A single ScrollTrigger to compute velocity and tween back to 0
      ScrollTrigger.create({
        start: 0,
        end: "max",
        onUpdate(self) {
          // px/s-ish, normalized to ~ -1..1
          const raw = clamp(self.getVelocity());
          const norm = raw / 1000;
          const strength = Math.min(1, Math.abs(norm));

          if (Math.abs(strength) > Math.abs(velocityProxy.s)) {
            velocityProxy.v = norm;
            velocityProxy.s = strength;
            gsap.to(velocityProxy, {
              v: 0,
              s: 0,
              duration: 0.8,
              ease: "sine.inOut",
              overwrite: true,
            });
          }
        },
      });

      // Draw only visible frames, and only when a quantized input changed.
      const tick = () => {
        const block = 1 + Math.round(velocityProxy.s * (maxBlock - 1));
        const shift = Math.round(velocityProxy.v * maxBlock * 0.5);
        for (const state of states) {
          if (!state.visible || !state.from || !state.to) {
            continue;
          }
          const level = Math.round(state.progress * levels) * (16 / levels);
          const key = `${level}:${block}:${shift}`;
          if (key !== state.lastKey) {
            state.lastKey = key;
            renderFrame(state, level, block, shift);
          }
        }
      };
      gsap.ticker.add(tick);
      return () => {
        isAlive = false;
        gsap.ticker.remove(tick);
      };
    },
    {
      scope: rootRef,
      dependencies: [isStatic, frames, resolution, steps, maxBlock],
      revertOnUpdate: true,
    }
  );

  return (
    <div className={className} ref={rootRef}>
      {frames.map((frame) => (
        <div
          className={cn(
            "relative mx-auto my-[20vh] aspect-video w-4/5 max-w-[600px] rounded-[10px] outline-2 outline-neutral-800 outline-dashed",
            frameClassName
          )}
          data-frame
          key={`${frame.from}|${frame.to}`}
        >
          <canvas
            aria-label={frame.alt}
            className="absolute inset-2 block h-[calc(100%-1rem)] w-[calc(100%-1rem)] [image-rendering:pixelated]"
            role={frame.alt === undefined ? undefined : "img"}
          />
        </div>
      ))}
    </div>
  );
}

export default ShaderOnScroll;
