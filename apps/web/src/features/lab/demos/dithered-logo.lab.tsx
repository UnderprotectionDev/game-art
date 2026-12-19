import { useMemo, useState } from "react";

import { testSpriteUrl } from "@/features/lab/test-image";
import { DitheredLogo } from "@/features/product/ui/components/ui/dithered-logo";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "DitheredLogo",
  kind: "free",
  source: "bunx --bun shadcn@latest add @componentry/dithered-logo",
  note: "Rendered with the exact usage example from componentry.fun docs. Hover to repel, click for a ripple.",
};

const ORIGINAL_LOGO = "https://componentry.dev/images/dithered-logo/logo.svg";

export default function DitheredLogoLab() {
  const sprite = useMemo(() => testSpriteUrl(128), []);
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
        Use procedural test sprite instead of the docs logo
      </label>
      {/* Docs usage, verbatim */}
      <div className="h-[600px] w-full bg-white text-black">
        <DitheredLogo
          blur={3.75}
          className="h-full w-full"
          cornerRadius={0.2}
          diffusionStrength={1}
          dotScale={1}
          gamma={1}
          gridSize={200}
          imageSrc={useSprite ? sprite : ORIGINAL_LOGO}
          invert
          scale={0.36}
        />
      </div>
    </div>
  );
}
