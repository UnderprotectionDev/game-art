import VerticalTabs from "@/features/product/ui/components/vertical-tabs";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "VerticalTabs",
  kind: "free",
  source: "bunx --bun shadcn@latest add @uselayouts/vertical-tabs",
  note: "Follows the uselayouts.com docs usage (<VerticalTabs />, no props) on the docs' dark full-height stage with the site's dark theme tokens.",
};

export default function VerticalTabsLab() {
  return (
    // uselayouts.com preview: dark theme, 1000px-tall #0a0a0a stage, content centered vertically.
    // The theme tokens are the site's own dark values (they differ from this app's .dark tokens).
    <div className="flex h-[1000px] w-full flex-col justify-center bg-[#0a0a0a] text-[lab(98.26%_0_0)] [--background:lab(2.75381%_0_0)] [--border:lab(100%_0_0/0.1)] [--foreground:lab(98.26%_0_0)] [--muted-foreground:lab(66.128%_0_0)] [--muted:lab(15.204%_0_0)]">
      <VerticalTabs />
    </div>
  );
}
