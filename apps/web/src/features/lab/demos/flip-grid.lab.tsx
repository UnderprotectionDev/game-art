import { useMemo, useState } from "react";

import { FlipGrid } from "@/features/product/ui/components/flip-grid/flip-grid";

import { testSpriteVariants } from "../gsap-lab-images";
import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Flip grid",
  kind: "gsap",
  source: "gsap/Flip (https://gsap.com/docs/v3/Plugins/Flip/)",
  note: "Switch layout or filter: Flip animates each tile from its old box to the new one; filtered tiles scale out and in.",
};

const LAYOUTS = [
  { id: "grid", label: "Grid", className: "grid grid-cols-4 gap-3" },
  { id: "row", label: "Row", className: "flex flex-wrap gap-1" },
  { id: "large", label: "Large", className: "grid grid-cols-2 gap-4" },
];

export default function FlipGridLab() {
  const [steps, setSteps] = useState(0);
  const items = useMemo(
    () =>
      testSpriteVariants(8, 64, 64, 16).map((src, index) => ({
        id: `item-${index + 1}`,
        group: index % 2 === 0 ? "Group A" : "Group B",
        content: (
          <figure className="space-y-1">
            <img
              alt={`Test sprite ${index + 1}`}
              className="aspect-square w-full [image-rendering:pixelated]"
              src={src}
            />
            <figcaption className="text-xs text-neutral-400">
              Item {index + 1}
            </figcaption>
          </figure>
        ),
      })),
    []
  );
  return (
    <div className="max-w-2xl space-y-6">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-neutral-400">
          Steps {steps === 0 ? "smooth" : steps}
        </span>
        <input
          max={8}
          min={0}
          onChange={(event) => {
            setSteps(Number(event.target.value));
          }}
          type="range"
          value={steps}
        />
      </label>
      <FlipGrid
        groups={["Group A", "Group B"]}
        itemClassName="min-w-16"
        items={items}
        layouts={LAYOUTS}
        steps={steps}
      />
    </div>
  );
}
