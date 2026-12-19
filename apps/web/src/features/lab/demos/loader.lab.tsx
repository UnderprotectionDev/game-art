import { useMemo, useState } from "react";

import { drawTestSprite } from "@/features/lab/test-image";
import { Loader } from "@/features/product/ui/components/loader/loader";
import type { LoaderDoneReason } from "@/features/product/ui/components/loader/loader";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Loader",
  kind: "own",
  source: "own (GSAP + Canvas 2D)",
  note: "Boot log, logo gathered from dots and a counter that follows real progress; Skip calls onDone.",
};

const LINES = [
  "Lorem ipsum 01",
  "Lorem ipsum 02",
  "Lorem ipsum 03",
  "Lorem ipsum 04",
  "Lorem ipsum 05",
];
const TASKS = 8;

/** Circle-masked test sprite: a shape with transparent surroundings. */
function logoUrl(size: number) {
  const canvas = drawTestSprite(size);
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.globalCompositeOperation = "destination-in";
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas.toDataURL("image/png");
}

/** Tasks that settle after random delays, standing in for real assets. */
function simulatedLoad() {
  return Array.from({ length: TASKS }, async () => {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    setTimeout(resolve, 300 + Math.random() * 2700);
    await promise;
  });
}

type Source = "controlled" | "tracked";

export default function LoaderLab() {
  const logo = useMemo(() => logoUrl(32), []);
  const [source, setSource] = useState<Source>("controlled");
  const [progress, setProgress] = useState(35);
  const [track, setTrack] = useState<Promise<void>[]>([]);
  const [run, setRun] = useState(0);
  const [done, setDone] = useState<LoaderDoneReason | null>(null);

  const restart = () => {
    setDone(null);
    setRun((count) => count + 1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-6 text-sm">
        <fieldset className="flex gap-4">
          <legend className="sr-only">Progress source</legend>
          <label className="flex items-center gap-1">
            <input
              checked={source === "controlled"}
              name="loader-source"
              onChange={() => {
                setSource("controlled");
              }}
              type="radio"
            />
            progress prop
          </label>
          <label className="flex items-center gap-1">
            <input
              checked={source === "tracked"}
              name="loader-source"
              onChange={() => {
                setSource("tracked");
              }}
              type="radio"
            />
            track promises
          </label>
        </fieldset>
        {source === "controlled" ? (
          <label className="flex items-center gap-2">
            Progress
            <input
              max={100}
              min={0}
              onChange={(event) => {
                setProgress(Number(event.currentTarget.value));
              }}
              type="range"
              value={progress}
            />
            <span className="font-mono tabular-nums">{progress}%</span>
          </label>
        ) : (
          <button
            className="rounded border border-neutral-600 px-2 py-1 hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-200"
            onClick={() => {
              setTrack(simulatedLoad());
              restart();
            }}
            type="button"
          >
            Simulate load ({TASKS} tasks)
          </button>
        )}
        <button
          className="rounded border border-neutral-600 px-2 py-1 hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-200"
          onClick={restart}
          type="button"
        >
          Reset loader
        </button>
        <output className="text-neutral-400">onDone: {done ?? "—"}</output>
      </div>
      <div className="h-[30rem] max-w-3xl overflow-hidden rounded border border-neutral-800">
        <Loader
          fullscreen={false}
          key={`${run}-${source}`}
          lines={LINES}
          logoSrc={logo}
          onDone={setDone}
          progress={source === "controlled" ? progress / 100 : undefined}
          track={source === "tracked" ? track : undefined}
        />
      </div>
    </div>
  );
}
