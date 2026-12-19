import RewriteDiff from "@/features/product/ui/components/RewriteDiff";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "RewriteDiff",
  kind: "free",
  source: "bun x --bun shadcn@latest add @react-bits/RewriteDiff-TS-TW",
  note: "Follows the reactbits.dev docs usage and preview: inline suggested-edit card with accept, reject and undo.",
};

export default function RewriteDiffLab() {
  return (
    // reactbits.dev preview container: 764x400, #0b0b0c, 1px white/5 border, 20px radius
    <div className="relative flex h-[400px] w-full max-w-[764px] items-center justify-center overflow-hidden rounded-[20px] border border-white/5 bg-[#0b0b0c] p-6 text-[#fafafa]">
      <RewriteDiff
        addedColor="#70e1ac"
        color="#fafafa"
        duration={260}
        fontSize={16}
        original="We can meet on Friday to review the design."
        radius={22}
        removedColor="#fc8d92"
        strikeThrough
        suggestion="We can meet on Thursday to finalize the design."
        surfaceColor="#19191b"
        title="Suggested edits"
        width={408}
      />
    </div>
  );
}
