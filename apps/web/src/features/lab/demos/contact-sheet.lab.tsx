import { useMemo, useState } from "react";

import { testSpriteUrl } from "@/features/lab/test-image";
import ContactSheet from "@/features/product/ui/components/kokonutui/contact-sheet";
import type { ContactFrame } from "@/features/product/ui/components/kokonutui/contact-sheet";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "ContactSheet",
  kind: "free",
  source: "npx shadcn@latest add https://kokonutui.com/r/contact-sheet.json",
  note: "Follows the kokonutui.com docs usage (<ContactSheet /> with its built-in demo roll) on the docs' light preview surface.",
};

const FRAME_COUNT = 8;

function makeFrames(src: string): ContactFrame[] {
  return Array.from({ length: FRAME_COUNT }, (_, index) => ({
    alt: `Item ${index + 1}`,
    src,
    x: (index % 4) / 3,
    y: 0.5,
    zoom: 1 + (index % 3) * 0.25,
  }));
}

export default function ContactSheetLab() {
  const spriteFrames = useMemo(() => makeFrames(testSpriteUrl(96)), []);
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
      {/* kokonutui.com preview surface (light theme): white page, p-8, min-h 400px, centered */}
      <div className="relative flex min-h-[400px] w-full max-w-[834px] items-center justify-center bg-white p-8 text-black/90">
        {useSprite ? <ContactSheet frames={spriteFrames} /> : <ContactSheet />}
      </div>
    </div>
  );
}
