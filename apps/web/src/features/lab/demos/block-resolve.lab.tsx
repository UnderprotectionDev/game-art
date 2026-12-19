import { useMemo, useState } from "react";

import { drawTestSprite } from "@/features/lab/test-image";
import BlockResolve from "@/features/product/ui/components/block-resolve/block-resolve";
import type { BlockResolveMode } from "@/features/product/ui/components/block-resolve/block-resolve";

import type { LabMeta } from "../lab-registry";

const REF = "/lab-refs/block-resolve";

export const meta: LabMeta = {
  kind: "paid",
  note: "Image resolves from coarse blocks to sharp in 30 discrete steps (~1.65 s) with a step counter; dither variant uses an ordered Bayer pattern.",
  refs: [
    `${REF}/kokonut-imagegen-01-start.webp`,
    `${REF}/kokonut-imagegen-02-mid.webp`,
    `${REF}/kokonut-imagegen-03-end.webp`,
    `${REF}/kokonut-imagegen-sequence.webp`,
    `${REF}/kokonut-dither-01-start.webp`,
    `${REF}/kokonut-dither-02-mid.webp`,
    `${REF}/kokonut-dither-03-end.webp`,
    `${REF}/kokonut-dither-sequence.webp`,
  ],
  source:
    "own (GSAP + Canvas 2D), from Kokonut Image Generation Card + Dither Reveal Hero references",
  title: "BlockResolve",
};

const MODES: BlockResolveMode[] = ["mosaic", "dither"];
const SIZES = [16, 32, 64];
const SCALES = [4, 8, 12];

export default function BlockResolveLab() {
  const [mode, setMode] = useState<BlockResolveMode>("mosaic");
  const [size, setSize] = useState(32);
  const [scale, setScale] = useState(8);
  const [steps, setSteps] = useState(30);
  const [duration, setDuration] = useState(1.65);
  const [run, setRun] = useState(0);
  const image = useMemo(() => drawTestSprite(size), [size]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-6 text-sm">
        <fieldset className="flex gap-3">
          <legend className="mb-1 text-neutral-400">Mode</legend>
          {MODES.map((value) => (
            <label className="flex items-center gap-1" key={value}>
              <input
                checked={mode === value}
                name="br-mode"
                onChange={() => {
                  setMode(value);
                }}
                type="radio"
              />
              {value}
            </label>
          ))}
        </fieldset>
        <fieldset className="flex gap-3">
          <legend className="mb-1 text-neutral-400">Source size</legend>
          {SIZES.map((value) => (
            <label className="flex items-center gap-1" key={value}>
              <input
                checked={size === value}
                name="br-size"
                onChange={() => {
                  setSize(value);
                }}
                type="radio"
              />
              {value}px
            </label>
          ))}
        </fieldset>
        <fieldset className="flex gap-3">
          <legend className="mb-1 text-neutral-400">Scale</legend>
          {SCALES.map((value) => (
            <label className="flex items-center gap-1" key={value}>
              <input
                checked={scale === value}
                name="br-scale"
                onChange={() => {
                  setScale(value);
                }}
                type="radio"
              />
              {value}×
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1">
          <span className="text-neutral-400">Steps: {steps}</span>
          <input
            max={60}
            min={6}
            onChange={(event) => {
              setSteps(Number(event.target.value));
            }}
            type="range"
            value={steps}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-neutral-400">
            Duration: {duration.toFixed(2)} s
          </span>
          <input
            max={4}
            min={0.5}
            onChange={(event) => {
              setDuration(Number(event.target.value));
            }}
            step={0.05}
            type="range"
            value={duration}
          />
        </label>
        <button
          className="rounded border border-neutral-600 px-3 py-1 hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-200"
          onClick={() => {
            setRun((n) => n + 1);
          }}
          type="button"
        >
          Resolve again
        </button>
      </div>
      <BlockResolve
        alt="Test sprite"
        duration={duration}
        image={image}
        mode={mode}
        replayKey={run}
        scale={scale}
        steps={steps}
      />
    </div>
  );
}
