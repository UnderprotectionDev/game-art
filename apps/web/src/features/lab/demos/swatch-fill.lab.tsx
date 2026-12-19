import { useMemo, useState } from "react";
import type { ReactNode } from "react";

import { SwatchFill } from "@/features/product/ui/components/swatch-fill/swatch-fill";
import type {
  Swatch,
  SwatchLayers,
} from "@/features/product/ui/components/swatch-fill/swatch-fill";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "SwatchFill",
  kind: "paid",
  source: "own (GSAP + Canvas 2D), behaviour from Kokonut Collection Feature",
  refs: [
    "/lab-refs/swatch-fill/01-start.webp",
    "/lab-refs/swatch-fill/02-mid.webp",
    "/lab-refs/swatch-fill/03-end.webp",
    "/lab-refs/swatch-fill/sequence.webp",
  ],
  note: "Fill lerps in 200 ms cubic-bezier(0,0,0.2,1); shadow and outline layers stay fixed; the ring slides in ~100 ms; the caption swaps instantly.",
};

const SWATCHES: Swatch[] = [
  { color: "#b48a5f", label: "Swatch A", value: "a" },
  { color: "#3c3c3f", label: "Swatch B", value: "b" },
  { color: "#2f4a3a", label: "Swatch C", value: "c" },
];

const SIZE = 32;

type PixelTest = (x: number, y: number) => boolean;

function maskUrl(test: PixelTest) {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return "";
  }
  ctx.fillStyle = "#000";
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      if (test(x, y)) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return canvas.toDataURL("image/png");
}

const inside: PixelTest = (x, y) =>
  Math.hypot(x + 0.5 - 16, y + 0.5 - 16) <= 13;

function captionWithHex(swatch: Swatch): ReactNode {
  return (
    <span>
      {swatch.label} <span className="text-neutral-500">{swatch.color}</span>
    </span>
  );
}

/** A neutral pixel disc with a crescent shadow and a 1 px outline. */
function buildLayers(): SwatchLayers {
  const isEdge: PixelTest = (x, y) =>
    inside(x, y) &&
    (!inside(x - 1, y) ||
      !inside(x + 1, y) ||
      !inside(x, y - 1) ||
      !inside(x, y + 1));
  return {
    fill: maskUrl(inside),
    outline: maskUrl(isEdge),
    shadow: maskUrl(
      (x, y) =>
        inside(x, y) &&
        !isEdge(x, y) &&
        Math.hypot(x + 0.5 - 13, y + 0.5 - 13) > 12
    ),
  };
}

export default function SwatchFillLab() {
  const layers = useMemo(() => buildLayers(), []);
  const [scale, setScale] = useState(8);

  return (
    <div className="space-y-6">
      <label className="flex w-48 flex-col gap-1 text-sm">
        <span className="text-neutral-400">Scale: {scale}×</span>
        <input
          max={12}
          min={2}
          onChange={(event) => {
            setScale(Number(event.target.value));
          }}
          type="range"
          value={scale}
        />
      </label>
      <div className="flex flex-wrap items-start gap-12">
        <figure className="space-y-2">
          <SwatchFill
            caption={captionWithHex}
            layers={layers}
            legend="Fill colour"
            outlineColor="#e5e5e5"
            scale={scale}
            shadowColor="rgba(0, 0, 0, 0.3)"
            swatches={SWATCHES}
          />
          <figcaption className="text-xs text-neutral-500">
            Canvas mask layers
          </figcaption>
        </figure>
        <figure className="space-y-2">
          <SwatchFill legend="Fill colour (SVG)" swatches={SWATCHES}>
            <svg
              aria-hidden="true"
              className="[shape-rendering:crispEdges]"
              height={256}
              viewBox="0 0 16 16"
              width={256}
            >
              <path d="M3 2h10v12H3z" fill="var(--swatch-fill)" />
              <path d="M10 2h3v12h-3z" fill="rgba(0,0,0,0.3)" />
              <path
                d="M3 2h10v12H3z"
                fill="none"
                stroke="#e5e5e5"
                strokeWidth={0.5}
              />
            </svg>
          </SwatchFill>
          <figcaption className="text-xs text-neutral-500">
            SVG children with var(--swatch-fill)
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
