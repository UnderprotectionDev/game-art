import { useState } from "react";

import { DrawBranches } from "@/features/product/ui/components/draw-branches/draw-branches";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Draw branches",
  kind: "gsap",
  source:
    "gsap/DrawSVGPlugin (https://gsap.com/docs/v3/Plugins/DrawSVGPlugin/)",
  note: "A root node splits into orthogonal branches drawn in steps; leaf nodes pop in after their branch.",
};

export default function DrawBranchesLab() {
  const [count, setCount] = useState(4);
  const [steps, setSteps] = useState(8);
  const [showLabels, setShowLabels] = useState(true);
  const labels = showLabels
    ? Array.from({ length: count }, (_, index) => `Item ${index + 1}`)
    : [];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-6 text-sm">
        <label className="flex items-center gap-2">
          <span className="text-neutral-400">Branches {count}</span>
          <input
            max={8}
            min={1}
            onChange={(event) => {
              setCount(Number(event.target.value));
            }}
            type="range"
            value={count}
          />
        </label>
        <label className="flex items-center gap-2">
          <span className="text-neutral-400">
            Steps {steps === 0 ? "smooth" : steps}
          </span>
          <input
            max={16}
            min={0}
            onChange={(event) => {
              setSteps(Number(event.target.value));
            }}
            type="range"
            value={steps}
          />
        </label>
        <label className="flex items-center gap-2">
          <input
            checked={showLabels}
            onChange={(event) => {
              setShowLabels(event.target.checked);
            }}
            type="checkbox"
          />
          Labels
        </label>
      </div>
      <DrawBranches
        count={count}
        labels={labels}
        steps={steps}
        title="Branch diagram"
      />
    </div>
  );
}
