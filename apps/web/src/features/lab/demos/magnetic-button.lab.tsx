import { useState } from "react";

import type { MagneticOverwrite } from "@/features/product/ui/components/magnetic-button/magnetic-button";
import { MagneticButton } from "@/features/product/ui/components/magnetic-button/magnetic-button";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Magnetic button",
  kind: "gsap",
  source: "https://demos.gsap.com/demo/magnetic-button-overwrite-modes",
  note: "Pointer pulls the button and its label; the four demo columns compare overwrite modes with and without a wiggle loop.",
};

const COLUMNS: {
  title: string;
  label: string;
  hint: string;
  overwrite: MagneticOverwrite;
  wiggle: boolean;
  background: string;
}[] = [
  {
    title: "magnetic only",
    label: "dynamic",
    hint: "no wiggle, overwrite: true",
    overwrite: true,
    wiggle: false,
    background: "#e5e5e5",
  },
  {
    title: "overwrite: false",
    label: "false",
    hint: "tweens may conflict",
    overwrite: false,
    wiggle: false,
    background: "#a3a3a3",
  },
  {
    title: "overwrite: true",
    label: "true",
    hint: "kills all other tweens on target",
    overwrite: true,
    wiggle: true,
    background: "linear-gradient(111deg, #d4d4d4 19%, #737373 73%)",
  },
  {
    title: 'overwrite: "auto"',
    label: "auto",
    hint: "kills only conflicting props",
    overwrite: "auto",
    wiggle: true,
    background: "linear-gradient(114deg, #fafafa 20%, #a3a3a3 65%)",
  },
];

export default function MagneticButtonLab() {
  const [strength, setStrength] = useState(0.4);
  return (
    <div className="space-y-8">
      <label className="flex items-center gap-3 text-sm">
        <span className="text-neutral-400">Strength {strength.toFixed(2)}</span>
        <input
          max={0.8}
          min={0.1}
          onChange={(event) => {
            setStrength(Number(event.target.value));
          }}
          step={0.05}
          type="range"
          value={strength}
        />
      </label>
      <div className="flex flex-wrap items-start justify-center gap-16">
        {COLUMNS.map((column) => (
          <div className="flex flex-col items-center gap-2" key={column.title}>
            <p className="text-center font-mono text-xs text-neutral-500">
              <b className="font-normal text-neutral-100">{column.title}</b>
              <br />
              {column.hint}
            </p>
            <MagneticButton
              background={column.background}
              overwrite={column.overwrite}
              showZone
              strength={strength}
              wiggle={column.wiggle}
            >
              {column.label}
            </MagneticButton>
          </div>
        ))}
      </div>
    </div>
  );
}
