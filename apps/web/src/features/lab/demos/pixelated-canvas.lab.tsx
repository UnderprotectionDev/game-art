import { useMemo, useState } from "react";

import { testSpriteUrl } from "@/features/lab/test-image";
import { PixelatedCanvas } from "@/features/product/ui/components/ui/pixelated-canvas";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "PixelatedCanvas",
  kind: "substitute",
  source:
    "bun x --bun shadcn@latest add https://ui.aceternity.com/registry/pixelated-canvas.json",
  note: "Substitute for PaceUI generative-grid (needs a paid API key) and Interfaces.show Diffusion Denoiser (no code published). Follows the aceternity pixelated-canvas-demo verbatim on the docs' light preview card.",
};

const ORIGINAL_IMAGE = "https://assets.aceternity.com/manu-red.png";

export default function PixelatedCanvasLab() {
  const sprite = useMemo(() => testSpriteUrl(32), []);
  const [useSprite, setUseSprite] = useState(false);
  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2 text-sm">
        <input
          checked={useSprite}
          onChange={(event) => {
            setUseSprite(event.target.checked);
          }}
          type="checkbox"
        />
        Use procedural test sprite instead of the docs image
      </label>
      {/* ui.aceternity.com preview frame (light theme) */}
      <div className="w-full max-w-[776px] overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100 p-4">
        <div className="overflow-hidden rounded-lg bg-white shadow-sm">
          <div className="relative flex min-h-[350px] w-full items-center justify-center p-10">
            {/* pixelated-canvas-demo.tsx, verbatim */}
            <div className="mx-auto mt-8">
              <PixelatedCanvas
                backgroundColor="#000000"
                cellSize={3}
                className="rounded-xl border border-neutral-800 shadow-lg"
                distortionMode="swirl"
                distortionRadius={80}
                distortionStrength={3}
                dotScale={0.9}
                dropoutStrength={0.4}
                followSpeed={0.2}
                height={500}
                interactive
                jitterSpeed={4}
                jitterStrength={4}
                sampleAverage
                shape="square"
                src={useSprite ? sprite : ORIGINAL_IMAGE}
                tintColor="#FFFFFF"
                tintStrength={0.2}
                width={400}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
