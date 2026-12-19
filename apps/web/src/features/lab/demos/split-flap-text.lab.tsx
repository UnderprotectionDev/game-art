import SplitFlapText from "@/features/product/ui/components/SplitFlapText";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "SplitFlapText",
  kind: "free",
  source: "bun x --bun shadcn@latest add @react-bits/SplitFlapText-TS-TW",
  note: "Follows the reactbits.dev docs usage and default preview (Board preset, Launch phrase set).",
};

export default function SplitFlapTextLab() {
  return (
    // reactbits.dev preview container: 764x360, #0b0b0c, 1px white/5 border, 20px radius
    <div className="relative flex h-[360px] w-full max-w-[764px] items-center justify-center overflow-hidden rounded-[20px] border border-white/5 bg-[#0b0b0c] p-4 text-[#fafafa]">
      <SplitFlapText
        align="left"
        charset="alphanumeric"
        cycleDelay={2400}
        depth={0.5}
        flipDuration={0.12}
        flipsPerChar={8}
        fontSize={52}
        gap={6}
        glare={0}
        intro
        loop
        order="left"
        padTo={12}
        stagger={0.06}
        textColor="#f8fafc"
        tileColor="#111827"
        tileRadius={8}
        tileStyle="board"
        words={["LAUNCH READY", "SYNC ONLINE", "SIGNAL LIVE"]}
      />
    </div>
  );
}
