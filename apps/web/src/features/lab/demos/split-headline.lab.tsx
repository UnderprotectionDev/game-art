import { useState } from "react";

import type { SplitHeadlineUnit } from "@/features/product/ui/components/split-headline/split-headline";
import { SplitHeadline } from "@/features/product/ui/components/split-headline/split-headline";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Split headline",
  kind: "gsap",
  source: "gsap/SplitText (https://gsap.com/docs/v3/Plugins/SplitText/)",
  note: "Masked headline entrance by chars, words or lines on a stepped ease; re-splits on resize.",
};

const UNITS: SplitHeadlineUnit[] = ["chars", "words", "lines"];

export default function SplitHeadlineLab() {
  const [by, setBy] = useState<SplitHeadlineUnit>("chars");
  const [steps, setSteps] = useState(4);
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-6 text-sm">
        <fieldset className="flex gap-3">
          <legend className="mb-2 text-neutral-400">Unit</legend>
          {UNITS.map((unit) => (
            <label className="flex items-center gap-1" key={unit}>
              <input
                checked={by === unit}
                name="split-unit"
                onChange={() => {
                  setBy(unit);
                }}
                type="radio"
              />
              {unit}
            </label>
          ))}
        </fieldset>
        <label className="flex items-center gap-2">
          <span className="text-neutral-400">
            Steps {steps === 0 ? "smooth" : steps}
          </span>
          <input
            max={8}
            min={0}
            onChange={(event) => {
              setSteps(Number(event.target.value));
            }}
            type="range"
            value={steps}
          />
        </label>
      </div>
      <SplitHeadline
        by={by}
        className="max-w-3xl text-5xl leading-tight font-semibold"
        stagger={by === "chars" ? 0.03 : 0.12}
        steps={steps}
        text="Lorem ipsum dolor sit amet, consectetur adipiscing elit"
      />
    </div>
  );
}
