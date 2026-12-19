import { useState } from "react";

import NotchedButton from "@/features/product/ui/components/notched-button/notched-button";
import type { NotchedButtonSize } from "@/features/product/ui/components/notched-button/notched-button";

import type { LabMeta } from "../lab-registry";

const REF = "/lab-refs/notched-button";

export const meta: LabMeta = {
  kind: "paid",
  note: "Pixel-notched corners (8×8, two 4 px steps), two-layer edge on outline, 150 ms cubic-bezier(0.4,0,0.2,1) hover, no press motion.",
  refs: [
    `${REF}/01-start.webp`,
    `${REF}/02-mid.webp`,
    `${REF}/03-end.webp`,
    `${REF}/sequence.webp`,
  ],
  source: "own (Tailwind + clip-path), from 8-bit template reference",
  title: "NotchedButton",
};

const SIZES: NotchedButtonSize[] = ["sm", "md"];

export default function NotchedButtonLab() {
  const [size, setSize] = useState<NotchedButtonSize>("md");
  const [step, setStep] = useState(4);
  const [clicks, setClicks] = useState(0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-6 text-sm">
        <fieldset className="flex gap-3">
          <legend className="mb-1 text-neutral-400">Size</legend>
          {SIZES.map((value) => (
            <label className="flex items-center gap-1" key={value}>
              <input
                checked={size === value}
                name="nb-size"
                onChange={() => {
                  setSize(value);
                }}
                type="radio"
              />
              {value}
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1">
          <span className="text-neutral-400">Notch step: {step} px</span>
          <input
            max={8}
            min={2}
            onChange={(event) => {
              setStep(Number(event.target.value));
            }}
            type="range"
            value={step}
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4 bg-white p-8">
        <NotchedButton
          onClick={() => {
            setClicks((n) => n + 1);
          }}
          size={size}
          step={step}
        >
          Button {clicks}
        </NotchedButton>
        <NotchedButton href="#lorem" size={size} step={step} variant="outline">
          Link
        </NotchedButton>
        <NotchedButton disabled size={size} step={step}>
          Disabled
        </NotchedButton>
      </div>
      <div className="flex flex-wrap items-center gap-4 p-8">
        <NotchedButton
          colors={{
            fill: "#f5f5f5",
            fillHover: "#d4d4d4",
            focus: "#f5f5f5",
            text: "#0a0a0a",
          }}
          size={size}
          step={step}
        >
          Lorem
        </NotchedButton>
        <NotchedButton
          colors={{
            edge: "#525252",
            fill: "#171717",
            fillHover: "#262626",
            focus: "#f5f5f5",
            text: "#f5f5f5",
          }}
          size={size}
          step={step}
          variant="outline"
        >
          Ipsum
        </NotchedButton>
      </div>
    </div>
  );
}
