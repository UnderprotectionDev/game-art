import { useMemo, useState } from "react";

import { PixelDisintegrate } from "@/features/product/ui/components/pixel-disintegrate/pixel-disintegrate";
import type { DisintegrateOrigin } from "@/features/product/ui/components/pixel-disintegrate/pixel-disintegrate";

import type { LabMeta } from "../lab-registry";
import { testSpriteUrl } from "../test-image";

export const meta: LabMeta = {
  title: "PixelDisintegrate",
  kind: "paid",
  source:
    "own (GSAP + Canvas 2D), behaviour from Aceternity Disintegrating Gallery",
  refs: [
    "/lab-refs/pixel-disintegrate/01-start.webp",
    "/lab-refs/pixel-disintegrate/02-mid.webp",
    "/lab-refs/pixel-disintegrate/03-end.webp",
    "/lab-refs/pixel-disintegrate/sequence.webp",
  ],
  note: "Tiles near the chosen edge break off and fall, then reassemble with a ~0.4 s ease-out. Hover the left sprite, or toggle the right one.",
};

const ORIGINS: DisintegrateOrigin[] = [
  "right",
  "left",
  "top",
  "bottom",
  "center",
  "random",
];

export default function PixelDisintegrateLab() {
  const src = useMemo(() => testSpriteUrl(32), []);
  const [isBroken, setIsBroken] = useState(false);
  const [tileSize, setTileSize] = useState(2);
  const [amount, setAmount] = useState(0.5);
  const [origin, setOrigin] = useState<DisintegrateOrigin>("right");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-6 text-sm">
        <button
          aria-pressed={isBroken}
          className="rounded border border-neutral-600 px-3 py-1 hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-200"
          onClick={() => {
            setIsBroken((value) => !value);
          }}
          type="button"
        >
          {isBroken ? "Reassemble" : "Break off"}
        </button>
        <label className="flex flex-col gap-1">
          <span className="text-neutral-400">Tile size: {tileSize} px</span>
          <input
            max={8}
            min={1}
            onChange={(event) => {
              setTileSize(Number(event.target.value));
            }}
            type="range"
            value={tileSize}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-neutral-400">
            Amount: {Math.round(amount * 100)}%
          </span>
          <input
            max={1}
            min={0.1}
            onChange={(event) => {
              setAmount(Number(event.target.value));
            }}
            step={0.05}
            type="range"
            value={amount}
          />
        </label>
        <fieldset className="flex flex-wrap gap-3">
          <legend className="mb-1 text-neutral-400">Origin</legend>
          {ORIGINS.map((value) => (
            <label className="flex items-center gap-1" key={value}>
              <input
                checked={origin === value}
                name="disintegrate-origin"
                onChange={() => {
                  setOrigin(value);
                }}
                type="radio"
              />
              {value}
            </label>
          ))}
        </fieldset>
      </div>
      <div className="flex flex-wrap gap-16 pb-48">
        <figure className="space-y-2">
          <PixelDisintegrate
            alt="Test sprite"
            amount={amount}
            origin={origin}
            src={src}
            tileSize={tileSize}
            trigger="hover"
          />
          <figcaption className="text-xs text-neutral-500">Hover</figcaption>
        </figure>
        <figure className="space-y-2">
          <PixelDisintegrate
            active={isBroken}
            alt="Test sprite"
            amount={amount}
            origin={origin}
            src={src}
            tileSize={tileSize}
          />
          <figcaption className="text-xs text-neutral-500">Button</figcaption>
        </figure>
      </div>
    </div>
  );
}
