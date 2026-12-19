import AIAgentLanes from "@/features/product/ui/components/kokonutui/ai-agent-lanes";

export default function AIAgentLanesLab() {
  return (
    // kokonutui.com preview surface (light theme): white page, p-8, min-h 400px, centered
    <div className="relative flex min-h-[400px] w-full max-w-[834px] items-center justify-center bg-white p-8 text-black/90">
      <AIAgentLanes />
    </div>
  );
}
