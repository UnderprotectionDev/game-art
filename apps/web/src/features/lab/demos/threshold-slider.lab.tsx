import { useMemo, useState } from "react";

import { drawTestSprite } from "@/features/lab/test-image";
import { ThresholdSlider } from "@/features/product/ui/components/threshold-slider/threshold-slider";
import type { ThresholdMode } from "@/features/product/ui/components/threshold-slider/threshold-slider";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Threshold slider",
  kind: "own",
  source: "own (Canvas 2D)",
  note: "Luminance cutoff to 1-bit, or alpha cutoff to hard transparency, redrawn live as the range moves.",
};

const MODES: ThresholdMode[] = ["luminance", "alpha"];

/** Test sprite with a radial alpha falloff so the alpha mode has something to cut. */
function fadedSprite(size: number) {
  const canvas = drawTestSprite(size);
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size * 0.7
    );
    gradient.addColorStop(0, "rgba(0, 0, 0, 1)");
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  return canvas.toDataURL("image/png");
}

export default function ThresholdSliderLab() {
  const src = useMemo(() => fadedSprite(64), []);
  const [mode, setMode] = useState<ThresholdMode>("luminance");
  const [value, setValue] = useState(128);
  return (
    <div className="space-y-6">
      <fieldset className="flex gap-4 text-sm">
        <legend className="mb-2 text-neutral-400">Mode</legend>
        {MODES.map((option) => (
          <label className="flex items-center gap-1" key={option}>
            <input
              checked={mode === option}
              name="threshold-mode"
              onChange={() => {
                setMode(option);
              }}
              type="radio"
            />
            {option}
          </label>
        ))}
      </fieldset>
      <ThresholdSlider
        alt="Test sprite"
        label={mode === "alpha" ? "Alpha cutoff" : "Luminance cutoff"}
        mode={mode}
        onValueChange={setValue}
        scale={5}
        src={src}
        value={value}
      />
    </div>
  );
}
