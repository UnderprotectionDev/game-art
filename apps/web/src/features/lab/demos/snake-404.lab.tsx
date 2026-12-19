import Snake404 from "@/features/product/ui/components/snake-404/snake-404";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Snake 404",
  kind: "free",
  source: "OriginKit snake-404 (user-supplied code)",
  note: "Follows the originkit.dev base preset: <Snake404 /> with its default props on the docs' 794x602 black stage. Arrow keys play page-wide.",
};

export default function Snake404Lab() {
  return (
    // originkit.dev stage: 794x602, 1px #3d3e3f border, 12px radius, black ground
    <div className="relative h-[602px] w-full max-w-[794px] overflow-hidden rounded-[12px] border border-[#3d3e3f] bg-black">
      <Snake404 />
    </div>
  );
}
