import LatticeLoader from "@/features/product/ui/components/LatticeLoader";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "LatticeLoader",
  kind: "free",
  source: "bun x --bun shadcn@latest add @react-bits/LatticeLoader-TS-TW",
  note: "Follows the reactbits.dev docs usage and default preview (working, orbit pattern, 3x3).",
};

export default function LatticeLoaderLab() {
  return (
    // reactbits.dev preview container: 764x400, #0b0b0c, 1px white/5 border, 20px radius
    <div className="relative flex h-[400px] w-full max-w-[764px] items-center justify-center overflow-hidden rounded-[20px] border border-white/5 bg-[#0b0b0c] p-6 text-[#fafafa]">
      <LatticeLoader
        cellSize={6}
        color="#f5f5f5"
        doneColor="#22c55e"
        doneLabel="Done in"
        errorColor="#ef4444"
        errorLabel="Failed after"
        fontSize={14}
        gap={2}
        glow={false}
        glowColor=""
        grid={3}
        idleOpacity={0.15}
        label="Thinking"
        pattern="orbit"
        shape="round"
        showTimer
        status="working"
        step={90}
      />
    </div>
  );
}
