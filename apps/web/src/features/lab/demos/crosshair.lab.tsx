import { useRef } from "react";

import Crosshair from "@/features/product/ui/components/Crosshair";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Crosshair",
  kind: "free",
  source: "bun x --bun shadcn@latest add @react-bits/Crosshair-TS-TW",
  note: "Follows the reactbits.dev docs usage and preview: container-scoped crosshair that locks onto the heading and buttons.",
};

export default function CrosshairLab() {
  const containerRef = useRef<HTMLDivElement>(null);
  return (
    // reactbits.dev preview container: 764x440, #0b0b0c, 1px white/5 border, 20px radius
    <div
      className="relative flex h-[440px] w-full max-w-[764px] items-center justify-center overflow-hidden rounded-[20px] border border-white/5 bg-[#0b0b0c] p-4 text-[#fafafa]"
      ref={containerRef}
    >
      <Crosshair
        blendMode="normal"
        clickPulse
        color="#ffffff"
        containerRef={containerRef}
        fade={0}
        gap={0}
        hideCursor={false}
        lineStyle="solid"
        opacity={0.85}
        showCoordinates
        smoothing={0.35}
        targetEffect="lock"
        thickness={1}
      />
      <div className="flex flex-col items-center px-6">
        <p
          className="text-[54.4px] leading-[57px] font-semibold tracking-[-1.5px]"
          data-crosshair-target
        >
          Built to the pixel
        </p>
        <p className="pt-4 text-[15px] text-[#a4a4ab]">
          Move around, then hover the buttons and the heading.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <button
            className="h-11 rounded-[10px] bg-[#fafafa] px-5 text-[15px] font-medium text-[#0b0b0c]"
            type="button"
          >
            Get started
          </button>
          <a
            className="flex h-11 items-center rounded-[10px] bg-white/[0.067] px-5 text-[15px] font-medium"
            href="https://github.com/DavidHDev/react-bits"
            rel="noreferrer"
            target="_blank"
          >
            View on GitHub
          </a>
        </div>
      </div>
    </div>
  );
}
