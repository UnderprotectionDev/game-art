import { useState } from "react";

import PixelFire from "@/features/product/ui/components/pixel-fire/pixel-fire";

import type { LabMeta } from "../lab-registry";

const REF = "/lab-refs/pixel-fire";

export const meta: LabMeta = {
  kind: "paid",
  note: "Cell-based fire on Canvas 2D (reference is WebGL2): ~9.5 px cells, continuous time, ~23 visual updates/s, pauses off-screen.",
  refs: [
    `${REF}/01-start.webp`,
    `${REF}/02-mid.webp`,
    `${REF}/03-end.webp`,
    `${REF}/sequence.webp`,
  ],
  source: "own (Canvas 2D), from 8-bit template reference",
  title: "PixelFire",
};

const PALETTES: Record<string, string[]> = {
  gray: ["#d4d4d4", "#a3a3a3", "#737373", "#525252", "#404040"],
  "ice (alpha)": [
    "#e0f2fecc",
    "#bae6fdaa",
    "#7dd3fc99",
    "#38bdf888",
    "#0ea5e966",
  ],
  warm: ["#fce49e", "#f8d1ad", "#f6cca4", "#f3c2af", "#e9aeb0"],
};

export default function PixelFireLab() {
  const [paletteName, setPaletteName] = useState("warm");
  const [cellSize, setCellSize] = useState(9.5);
  const [fps, setFps] = useState(23);
  const [height, setHeight] = useState(0.55);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-6 text-sm">
        <fieldset className="flex gap-3">
          <legend className="mb-1 text-neutral-400">Palette</legend>
          {Object.keys(PALETTES).map((name) => (
            <label className="flex items-center gap-1" key={name}>
              <input
                checked={paletteName === name}
                name="pf-palette"
                onChange={() => {
                  setPaletteName(name);
                }}
                type="radio"
              />
              {name}
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1">
          <span className="text-neutral-400">Cell: {cellSize} px</span>
          <input
            max={24}
            min={4}
            onChange={(event) => {
              setCellSize(Number(event.target.value));
            }}
            step={0.5}
            type="range"
            value={cellSize}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-neutral-400">Updates/s: {fps}</span>
          <input
            max={60}
            min={4}
            onChange={(event) => {
              setFps(Number(event.target.value));
            }}
            type="range"
            value={fps}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-neutral-400">
            Height: {Math.round(height * 100)}%
          </span>
          <input
            max={1}
            min={0.2}
            onChange={(event) => {
              setHeight(Number(event.target.value));
            }}
            step={0.05}
            type="range"
            value={height}
          />
        </label>
      </div>
      <PixelFire
        cellSize={cellSize}
        className="h-[420px] w-full max-w-5xl border border-neutral-800 bg-neutral-100"
        fps={fps}
        height={height}
        palette={PALETTES[paletteName]}
      >
        <div className="flex h-[420px] flex-col items-center justify-center gap-3 text-neutral-900">
          <p className="text-4xl font-semibold">Lorem ipsum</p>
          <p className="text-neutral-600">
            Text stays readable above the fire.
          </p>
        </div>
      </PixelFire>
    </div>
  );
}
