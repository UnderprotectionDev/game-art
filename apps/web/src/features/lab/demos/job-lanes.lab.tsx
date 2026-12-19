import { useState } from "react";

import JobLanes from "@/features/product/ui/components/job-lanes/job-lanes";
import type { JobLane } from "@/features/product/ui/components/job-lanes/job-lanes";

import type { LabMeta } from "../lab-registry";

const REF = "/lab-refs/job-lanes";

export const meta: LabMeta = {
  kind: "paid",
  note: "One node fans out into lanes that start 150 ms apart, finish at different times, one errors and retries, then results join (~5 s, Agent Flow time scale).",
  refs: [
    `${REF}/fleet-01-start.webp`,
    `${REF}/fleet-02-mid.webp`,
    `${REF}/fleet-03-end.webp`,
    `${REF}/fleet-sequence.webp`,
    `${REF}/kokonut-agentflow-01-start.webp`,
    `${REF}/kokonut-agentflow-02-mid.webp`,
    `${REF}/kokonut-agentflow-03-end.webp`,
    `${REF}/kokonut-agentflow-sequence.webp`,
  ],
  source: "own (GSAP), from Fleet template + Kokonut Agent Flow references",
  title: "JobLanes",
};

const ALL_LANES: JobLane[] = [
  { duration: 1.4, id: "a", label: "Item 1" },
  { duration: 1.9, id: "b", label: "Item 2" },
  { duration: 1.6, failAt: 0.45, id: "c", label: "Item 3", retryDuration: 1.2 },
  { duration: 2.6, id: "d", label: "Item 4" },
  { duration: 1.1, id: "e", label: "Item 5" },
  { duration: 2.2, id: "f", label: "Item 6" },
];

export default function JobLanesLab() {
  const [count, setCount] = useState(4);
  const [withFailure, setWithFailure] = useState(true);
  const [showConnectors, setShowConnectors] = useState(true);
  const [loop, setLoop] = useState(false);
  const [run, setRun] = useState(0);
  const lanes = ALL_LANES.slice(0, count).map((lane) =>
    withFailure ? lane : { ...lane, failAt: undefined }
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-6 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-neutral-400">Lanes: {count}</span>
          <input
            max={6}
            min={1}
            onChange={(event) => {
              setCount(Number(event.target.value));
            }}
            type="range"
            value={count}
          />
        </label>
        <label className="flex items-center gap-1">
          <input
            checked={withFailure}
            onChange={(event) => {
              setWithFailure(event.target.checked);
            }}
            type="checkbox"
          />
          One lane fails and retries
        </label>
        <label className="flex items-center gap-1">
          <input
            checked={showConnectors}
            onChange={(event) => {
              setShowConnectors(event.target.checked);
            }}
            type="checkbox"
          />
          Connectors
        </label>
        <label className="flex items-center gap-1">
          <input
            checked={loop}
            onChange={(event) => {
              setLoop(event.target.checked);
            }}
            type="checkbox"
          />
          Loop (4.2 s pause)
        </label>
        <button
          className="rounded border border-neutral-600 px-3 py-1 hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-200"
          onClick={() => {
            setRun((n) => n + 1);
          }}
          type="button"
        >
          Run again
        </button>
      </div>
      <JobLanes
        className="max-w-3xl"
        joinLabel="Join"
        lanes={lanes}
        loop={loop}
        replayKey={run}
        rootLabel="Job"
        showConnectors={showConnectors}
      />
    </div>
  );
}
