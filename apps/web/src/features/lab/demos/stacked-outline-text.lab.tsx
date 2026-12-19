import { StackedOutlineText } from "@/features/product/ui/components/stacked-outline-text";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "StackedOutlineText",
  kind: "free",
  source: "bunx --bun shadcn@latest add @uselayouts/stacked-outline-text",
  note: 'Follows the uselayouts.com docs usage (<StackedOutlineText text="LMNO" />) on the docs\' full-height black stage. Drag the type; arrow keys nudge it.',
};

export default function StackedOutlineTextLab() {
  return (
    // uselayouts.com preview: 1000px-tall black stage, the component fills it.
    <div className="h-[1000px] w-full bg-black">
      <StackedOutlineText text="LMNO" />
    </div>
  );
}
