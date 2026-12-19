import AIAgentLanes from "@/features/product/ui/components/kokonutui/ai-agent-lanes";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "AI Agent Lanes",
  kind: "substitute",
  source:
    "bun x --bun shadcn@latest add https://kokonutui.com/r/ai-agent-lanes.json",
  note: "Substitute for Interfaces.show Sub-agent Fanout (no code published). Follows the kokonutui.com docs preview: no props, so it plays the built-in demo run with Play and a scrubber.",
};

export default function AIAgentLanesLab() {
  return (
    // kokonutui.com preview surface (light theme): white page, p-8, min-h 400px, centered
    <div className="relative flex min-h-[400px] w-full max-w-[834px] items-center justify-center bg-white p-8 text-black/90">
      <AIAgentLanes />
    </div>
  );
}
