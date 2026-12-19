import { useMemo, useState } from "react";

import { ShaderOnScroll } from "@/features/product/ui/components/shader-on-scroll/shader-on-scroll";

import { testSpriteVariant } from "../gsap-lab-images";

const FRAME_COUNT = 5;

export default function ShaderOnScrollLab() {
  const frames = useMemo(
    () =>
      Array.from({ length: FRAME_COUNT }, (_, index) => ({
        from: testSpriteVariant(index * 2, 160, 90, 16),
        to: testSpriteVariant(index * 2 + 3, 160, 90, 32),
        alt: `Test image ${index + 1}`,
      })),
    []
  );
  const [steps, setSteps] = useState(8);
  const [maxBlock, setMaxBlock] = useState(6);
  return (
    <div>
      <div className="flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2">
          <span className="text-neutral-400">Steps {steps}</span>
          <input
            max={16}
            min={1}
            onChange={(event) => {
              setSteps(Number(event.target.value));
            }}
            type="range"
            value={steps}
          />
        </label>
        <label className="flex items-center gap-2">
          <span className="text-neutral-400">Max block {maxBlock}</span>
          <input
            max={12}
            min={1}
            onChange={(event) => {
              setMaxBlock(Number(event.target.value));
            }}
            type="range"
            value={maxBlock}
          />
        </label>
      </div>
      <p className="mt-[20vh] text-center text-neutral-500">Scroll down</p>
      <ShaderOnScroll frames={frames} maxBlock={maxBlock} steps={steps} />
      <div className="h-[10vh]" />
    </div>
  );
}
