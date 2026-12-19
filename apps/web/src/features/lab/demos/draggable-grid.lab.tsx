import { useMemo, useState } from "react";

import { testSpriteUrl } from "@/features/lab/test-image";
import DraggableGrid from "@/features/product/ui/components/draggable-grid/draggable-grid";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Draggable Grid",
  kind: "free",
  source: "OriginKit draggable-grid (user-supplied code)",
  note: "Follows the originkit.dev base preset (8 items, 15 columns, 200x200, rounded 3, gap 5, wheel off) on the docs' 794x602 stage. Drag inside the box.",
};

// The component's own default items (originkit.dev base preset). Its props type marks every
// prop as required, so the preset values are passed explicitly.
const ORIGINAL_ITEMS = [
  "612d1402-0ad9-4135-3bbc-a30a6a252b00",
  "6d2ad64a-102d-4eab-0efe-31479e34b500",
  "be854dd1-37aa-4fc7-f569-fdb948109300",
  "51984031-9176-484b-f5e0-4af9a8e9ed00",
  "34ce1842-4b7a-4d52-0302-38582c341700",
  "88369c6d-00cc-4ac9-74ca-0f0965e06300",
  "aeaa0756-9647-4f6c-d900-204bd25e4a00",
  "316d1761-fd79-4ca9-b8d4-f2bb20521a00",
].map((id) => ({
  alt: "",
  image: {
    src: `https://imagedelivery.net/IEUjvl3YUlxY-MrTpOAWDQ/${id}/w=800`,
  },
}));

export default function DraggableGridLab() {
  const spriteItems = useMemo(
    () =>
      Array.from({ length: ORIGINAL_ITEMS.length }, (_, index) => ({
        image: { alt: `Item ${index + 1}`, src: testSpriteUrl(160) },
      })),
    []
  );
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
        Use procedural test sprite instead of the docs photos
      </label>
      {/* originkit.dev stage: 794x602, 1px #3d3e3f border, 12px radius, black ground */}
      <div className="relative h-[602px] w-full max-w-[794px] overflow-hidden rounded-[12px] border border-[#3d3e3f] bg-black">
        <DraggableGrid
          columns={15}
          enableWheel={false}
          gap={5}
          imageHeight={200}
          imageWidth={200}
          items={useSprite ? spriteItems : ORIGINAL_ITEMS}
          placeholderColor="#1a1a1f"
          rounded={3}
        />
      </div>
    </div>
  );
}
