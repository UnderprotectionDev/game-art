import { useMemo, useState } from "react";

import { testSpriteUrl } from "@/features/lab/test-image";
import { IntegerZoom } from "@/features/product/ui/components/integer-zoom/integer-zoom";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Integer zoom",
  kind: "own",
  source: "own (Canvas 2D)",
  note: "1× to 16× in whole steps only, nearest-neighbour pixels, pixel grid from the threshold scale.",
};

export default function IntegerZoomLab() {
  const src = useMemo(() => testSpriteUrl(48), []);
  const [showGrid, setShowGrid] = useState(true);
  const [gridThreshold, setGridThreshold] = useState(6);
  const [scale, setScale] = useState(4);
  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center gap-6 text-sm">
        <label className="flex items-center gap-2">
          <input
            checked={showGrid}
            onChange={(event) => {
              setShowGrid(event.currentTarget.checked);
            }}
            type="checkbox"
          />
          Pixel grid
        </label>
        <label className="flex items-center gap-2">
          Grid from
          <input
            max={16}
            min={2}
            onChange={(event) => {
              setGridThreshold(Number(event.currentTarget.value));
            }}
            type="range"
            value={gridThreshold}
          />
          <span className="font-mono tabular-nums">{gridThreshold}×</span>
        </label>
        <span className="text-neutral-400">onScaleChange: {scale}×</span>
      </div>
      <IntegerZoom
        alt="Test sprite"
        defaultScale={4}
        gridThreshold={gridThreshold}
        onScaleChange={setScale}
        showGrid={showGrid}
        src={src}
        viewportClassName="h-[28rem]"
      />
    </div>
  );
}
