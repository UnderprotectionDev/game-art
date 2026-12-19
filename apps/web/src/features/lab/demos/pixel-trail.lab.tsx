import PixelTrail from "@/features/product/ui/components/PixelTrail";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "PixelTrail",
  kind: "free",
  source: "bun x --bun shadcn@latest add @react-bits/PixelTrail-TS-TW",
  note: "Follows the reactbits.dev docs usage and default preview (Classic preset). Move the pointer over the box.",
};

export default function PixelTrailLab() {
  return (
    // reactbits.dev preview container: 764x400, #0b0b0c, 1px white/5 border, 20px radius
    <div className="relative flex h-[400px] w-full max-w-[764px] items-center justify-center overflow-hidden rounded-[20px] border border-white/5 bg-[#0b0b0c] text-[#fafafa]">
      <PixelTrail
        clickBurst={false}
        color="#A855F7"
        decay="fade"
        flow={0}
        gap={0.08}
        glow={0.4}
        gooeyFilter={{ strength: 2 }}
        gravity={0}
        gridSize={50}
        interpolate={5}
        maxAge={500}
        shape="square"
        shine={0.6}
        sparkle={0}
        trailColor="#A855F7"
        trailSize={0.1}
      />
      <p className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 text-sm text-[#a1a1aa]">
        Move around
      </p>
    </div>
  );
}
