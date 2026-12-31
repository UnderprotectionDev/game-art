import { Slider } from "@gameartcraft/ui/components/slider";
import type { CSSProperties } from "react";

import { useEffectEditor } from "./effect-editor-env";

/** One setting of the draft, with what its ends mean. */
export function DraftSlider({
  label,
  value,
  shown,
  min,
  max = 100,
  ends,
  mark,
  tone,
  onChange,
}: {
  label: string;
  value: number;
  /** The value as it reads: "70%". */
  shown: string;
  min: number;
  max?: number;
  ends: readonly [string, string];
  /** A value worth going back to. */
  mark?: number;
  tone?: "danger";
  onChange: (value: number) => void;
}) {
  const { saving } = useEffectEditor();
  const style: (CSSProperties & Record<"--mark", number>) | undefined =
    mark === undefined ? undefined : { "--mark": (mark - min) / (max - min) };
  return (
    <div className="vfx-slider" data-tone={tone}>
      <div className="vfx-slider-head">
        <span>{label}</span>
        <output aria-live="off">{shown}</output>
      </div>
      <div className="vfx-slider-track" style={style}>
        {mark !== undefined && <i aria-hidden="true" />}
        <Slider
          aria-label={label}
          aria-valuetext={shown}
          min={min}
          max={max}
          step={1}
          value={[value]}
          disabled={saving.pending}
          onValueChange={(next: number | readonly number[]) => {
            const [moved] = [next].flat();
            if (moved !== undefined) {
              onChange(moved);
            }
          }}
        />
      </div>
      <div className="vfx-slider-ends" aria-hidden="true">
        <span>{ends[0]}</span>
        <span>{ends[1]}</span>
      </div>
    </div>
  );
}
