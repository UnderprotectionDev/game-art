import { useMemo, useState } from "react";

import { PixelFall } from "@/features/product/ui/components/pixel-fall/pixel-fall";

import type { LabMeta } from "../lab-registry";
import { testSpriteUrl } from "../test-image";

export const meta: LabMeta = {
  title: "Pixel fall",
  kind: "gsap",
  source:
    "gsap/Physics2DPlugin (https://gsap.com/docs/v3/Plugins/Physics2DPlugin/)",
  note: "The image is split into cells that launch and fall under gravity; reset reassembles them in steps.",
};

export default function PixelFallLab() {
  const src = useMemo(() => testSpriteUrl(32), []);
  const [fallen, setFallen] = useState(false);
  const [gravity, setGravity] = useState(900);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-6 text-sm">
        <button
          aria-pressed={fallen}
          className="rounded border border-neutral-600 px-3 py-1 hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-200"
          onClick={() => {
            setFallen((value) => !value);
          }}
          type="button"
        >
          {fallen ? "Reset" : "Drop"}
        </button>
        <label className="flex items-center gap-2">
          <span className="text-neutral-400">Gravity {gravity}</span>
          <input
            max={2000}
            min={200}
            onChange={(event) => {
              setGravity(Number(event.target.value));
            }}
            step={100}
            type="range"
            value={gravity}
          />
        </label>
      </div>
      <PixelFall
        alt="Test image"
        cellSize={10}
        cells={32}
        fallDistance={200}
        fallen={fallen}
        gravity={gravity}
        src={src}
      />
    </div>
  );
}
