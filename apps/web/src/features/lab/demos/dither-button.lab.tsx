import { useState } from "react";

import { DitherButton } from "@/features/product/ui/components/dither-kit/button";
import type { ButtonVariant } from "@/features/product/ui/components/dither-kit/button";
import type { DitherColor } from "@/features/product/ui/components/dither-kit/palette";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Dither Button",
  kind: "substitute",
  source: "bun x --bun shadcn@latest add https://tripwire.sh/r/button.json",
  note: "Substitute for Vibrant Pixel Ripple Button (prompt-only, no code). Follows the tripwire.sh/dither-kit button preview: gradient, blue, aura bloom, with the same variant, color and bloom pickers.",
};

const VARIANTS: ButtonVariant[] = ["gradient", "dotted", "hatched", "solid"];
const COLORS: DitherColor[] = [
  "blue",
  "purple",
  "green",
  "pink",
  "orange",
  "red",
];

function Pill({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <button
      aria-pressed={active}
      className={`rounded-md border px-2 py-1 font-mono text-[11px] transition-colors ${
        active
          ? "border-transparent bg-[#34a6ff] text-white"
          : "border-[#27272a] text-[#b4b4b4] hover:border-[#eee]/25 hover:text-[#eee]"
      }`}
      onClick={onPress}
      type="button"
    >
      {label}
    </button>
  );
}

export default function DitherButtonLab() {
  const [variant, setVariant] = useState<ButtonVariant>("gradient");
  const [color, setColor] = useState<DitherColor>("blue");
  const [bloom, setBloom] = useState(true);
  const bloomValue = bloom ? "aura" : "off";
  return (
    // tripwire.sh/dither-kit docs: dark (#0d0d0f, foreground #eee), preview block h-64, 848px wide.
    <div className="w-full max-w-[880px] bg-[#0d0d0f] p-4 text-[#eee] [--foreground:#eee]">
      <div className="relative h-64">
        <div className="flex h-full flex-col justify-between gap-4 py-1">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-1.5">
              {VARIANTS.map((value) => (
                <Pill
                  active={variant === value}
                  key={value}
                  label={value}
                  onPress={() => {
                    setVariant(value);
                  }}
                />
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {COLORS.map((value) => (
                <Pill
                  active={color === value}
                  key={value}
                  label={value}
                  onPress={() => {
                    setColor(value);
                  }}
                />
              ))}
            </div>
            <Pill
              active={bloom}
              label="bloom"
              onPress={() => {
                setBloom((on) => !on);
              }}
            />
          </div>
          <div className="flex flex-1 flex-wrap content-center items-center gap-3">
            <DitherButton
              bloom={bloomValue}
              color={color}
              type="button"
              variant={variant}
            >
              save changes
            </DitherButton>
            <DitherButton
              bloom={bloomValue}
              className="px-6 py-3 text-sm"
              color={color}
              type="button"
              variant={variant}
            >
              deploy →
            </DitherButton>
            <DitherButton
              bloom={bloomValue}
              color={color}
              disabled
              type="button"
              variant={variant}
            >
              disabled
            </DitherButton>
          </div>
          <span className="font-mono text-[11px] leading-relaxed text-[#b4b4b4]">
            a real {"<button>"} — the dither eases denser on hover, denser still
            while pressed. size it with className like any button.
          </span>
        </div>
      </div>
    </div>
  );
}
