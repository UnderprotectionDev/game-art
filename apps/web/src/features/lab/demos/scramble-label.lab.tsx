import { useState } from "react";

import { ScrambleLabel } from "@/features/product/ui/components/scramble-label/scramble-label";

const CHARSETS: Record<string, string> = {
  blocks: "░▒▓█▖▗▘▝",
  binary: "01",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
};

export default function ScrambleLabelLab() {
  const [charset, setCharset] = useState("blocks");
  const [speed, setSpeed] = useState(0.6);
  const chars = CHARSETS[charset] ?? "01";
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-6 text-sm">
        <fieldset className="flex gap-3">
          <legend className="mb-2 text-neutral-400">Chars</legend>
          {Object.keys(CHARSETS).map((key) => (
            <label className="flex items-center gap-1" key={key}>
              <input
                checked={charset === key}
                name="scramble-chars"
                onChange={() => {
                  setCharset(key);
                }}
                type="radio"
              />
              {key}
            </label>
          ))}
        </fieldset>
        <label className="flex items-center gap-2">
          <span className="text-neutral-400">Speed {speed.toFixed(1)}</span>
          <input
            max={1}
            min={0.1}
            onChange={(event) => {
              setSpeed(Number(event.target.value));
            }}
            step={0.1}
            type="range"
            value={speed}
          />
        </label>
      </div>
      <ScrambleLabel
        as="p"
        chars={chars}
        className="font-mono text-3xl"
        speed={speed}
        text="Lorem ipsum dolor"
      />
      <button
        className="rounded border border-neutral-600 px-3 py-1 font-mono text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-200"
        type="button"
      >
        <ScrambleLabel
          chars={chars}
          delay={0.4}
          replayOnHover
          speed={speed}
          text="Item 1"
        />
      </button>
    </div>
  );
}
