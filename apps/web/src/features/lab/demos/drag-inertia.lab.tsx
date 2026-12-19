import { useMemo, useState } from "react";

import { DragInertia } from "@/features/product/ui/components/drag-inertia/drag-inertia";

import { testSpriteVariants } from "../gsap-lab-images";
import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Drag with inertia",
  kind: "gsap",
  source:
    "gsap/Draggable + gsap/InertiaPlugin (https://gsap.com/docs/v3/Plugins/Draggable/)",
  note: "Throw the tiles: momentum carries them inside the board and they land on a whole cell. Arrow keys move the focused tile.",
};

export default function DragInertiaLab() {
  const [liveSnap, setLiveSnap] = useState(false);
  const items = useMemo(
    () =>
      testSpriteVariants(5, 48, 48, 16).map((src, index) => ({
        id: `tile-${index + 1}`,
        label: `Item ${index + 1}`,
        content: (
          <img
            alt=""
            className="pointer-events-none size-full [image-rendering:pixelated]"
            draggable={false}
            src={src}
          />
        ),
      })),
    []
  );
  return (
    <div className="space-y-6">
      <label className="flex items-center gap-2 text-sm">
        <input
          checked={liveSnap}
          onChange={(event) => {
            setLiveSnap(event.target.checked);
          }}
          type="checkbox"
        />
        Snap while dragging
      </label>
      <DragInertia
        cellSize={48}
        columns={12}
        items={items}
        liveSnap={liveSnap}
        rows={7}
      />
    </div>
  );
}
