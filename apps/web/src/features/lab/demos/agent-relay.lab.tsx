import AgentRelay from "@/features/product/ui/components/AgentRelay";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "AgentRelay",
  kind: "free",
  source: "bun x --bun shadcn@latest add @react-bits/AgentRelay-TS-TW",
  note: "Follows the reactbits.dev docs usage and preview: router fans out to Scout, Studio and Forge.",
};

const AGENTS = [
  { id: "scout", name: "Scout", task: "Research", color: "#46bfa6" },
  { id: "studio", name: "Studio", task: "Design", color: "#a689ff" },
  { id: "forge", name: "Forge", task: "Engineering", color: "#fc995c" },
];

export default function AgentRelayLab() {
  return (
    // reactbits.dev preview container: 764x400, #0b0b0c, 1px white/5 border, 20px radius
    <div className="relative flex h-[400px] w-full max-w-[764px] items-center justify-center overflow-hidden rounded-[20px] border border-white/5 bg-[#0b0b0c] p-6 text-[#fafafa]">
      <AgentRelay
        agents={AGENTS}
        colored
        disabled={false}
        duration={720}
        showTasks
        spacing={12}
        width={356}
      />
    </div>
  );
}
