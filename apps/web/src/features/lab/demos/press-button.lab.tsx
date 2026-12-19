import { PressButton } from "@/features/product/ui/components/ui/press-button";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "PressButton",
  kind: "free",
  source: "https://grootstudio.dev/components/press-button",
  note: "Follows the grootstudio.dev preview code verbatim (Custom Pink, Default, Custom Indigo) on the site's dark theme tokens.",
};

export default function PressButtonLab() {
  return (
    // grootstudio.dev preview: 788x400, dark theme, set through the site's own token values.
    <div className="flex h-[400px] w-full max-w-[788px] items-center justify-center bg-[lab(2.75381%_0_0)] text-[lab(80.0428%_0.72_0.22)] [--background:lab(2.75381%_0_0)] [--foreground:lab(80.0428%_0.72_0.22)] [--secondary-foreground:lab(98.26%_0_0)] [--secondary:lab(15.204%_0_0)]">
      {/* Preview code from grootstudio.dev, verbatim */}
      <div className="flex flex-col items-center gap-12 p-12">
        {/* Custom Theming via Tailwind Classes */}
        <div className="flex flex-wrap items-center justify-center gap-6">
          <PressButton className="border-[#9d174d] bg-pink-500 text-white shadow-[4px_4px_0_0_#9d174d]">
            Custom Pink
          </PressButton>

          <PressButton>Default</PressButton>

          <PressButton className="border-[#3730a3] bg-indigo-600 text-white shadow-[4px_4px_0_0_#3730a3]">
            Custom Indigo
          </PressButton>
        </div>
      </div>
    </div>
  );
}
