import StickyFooterDemo from "@/features/product/ui/components/sticky-footer-demo";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Sticky Footer",
  kind: "free",
  source: "https://fancycomponents.dev/docs/components/blocks/sticky-footer",
  note: "Doc example as-is, in the docs' 660x530 rounded preview box. Scroll inside it to reveal the footer.",
};

export default function StickyFooterLab() {
  return (
    // fancycomponents.dev preview box: 1px #e7e5e4 border, rounded-2xl, 660x530.
    // The live docs size the red main panel to the box (h-full w-full); the installed file
    // uses w-dvw h-dvh, so the child selector below sizes it to the box the same way.
    <div className="w-full max-w-[662px] overflow-hidden rounded-2xl border border-[#e7e5e4]">
      <div className="relative flex h-[530px] w-full items-center justify-center overflow-hidden rounded-2xl [&>div>div:first-child]:h-full [&>div>div:first-child]:w-full">
        <StickyFooterDemo />
      </div>
    </div>
  );
}
