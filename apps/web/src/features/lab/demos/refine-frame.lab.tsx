import { useMemo, useState } from "react";

import { testSpriteUrl } from "@/features/lab/test-image";
import RefineFrame from "@/features/product/ui/components/RefineFrame";
import type { RefineFrameStatus } from "@/features/product/ui/components/RefineFrame";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "RefineFrame",
  kind: "free",
  source: "bun x --bun shadcn@latest add @react-bits/RefineFrame-TS-TW",
  note: "Follows the reactbits.dev docs usage and default preview (Complete, 4:3, 416px, docs image).",
};

const ORIGINAL_IMAGE =
  "https://images.unsplash.com/photo-1721407964262-f9864b562453?q=80&w=1180&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D";
const STATUSES: RefineFrameStatus[] = [
  "queued",
  "generating",
  "refining",
  "complete",
  "error",
];

export default function RefineFrameLab() {
  const sprite = useMemo(() => testSpriteUrl(32), []);
  const [useSprite, setUseSprite] = useState(false);
  const [status, setStatus] = useState<RefineFrameStatus>("complete");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2">
          Status
          <select
            className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1"
            onChange={(event) => {
              const next = STATUSES.find(
                (value) => value === event.target.value
              );
              if (next !== undefined) {
                setStatus(next);
              }
            }}
            value={status}
          >
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input
            checked={useSprite}
            onChange={(event) => {
              setUseSprite(event.target.checked);
            }}
            type="checkbox"
          />
          Use procedural test sprite instead of the docs image
        </label>
      </div>
      {/* reactbits.dev preview container: 764x400, #0b0b0c, 1px white/5 border, 20px radius */}
      <div className="relative flex h-[400px] w-full max-w-[764px] items-center justify-center overflow-hidden rounded-[20px] border border-white/5 bg-[#0b0b0c] p-6 text-[#fafafa]">
        <RefineFrame
          aspectRatio="4 / 3"
          background="#1c1c1e"
          color="#f5f5f5"
          hideAfter={1200}
          onRetry={() => {
            setStatus("generating");
          }}
          radius={16}
          retryLabel="Retry"
          showStatus
          stageDuration={400}
          status={status}
          sweep
          width={416}
        >
          <img
            alt="Clouds over mountains"
            crossOrigin="anonymous"
            src={useSprite ? sprite : ORIGINAL_IMAGE}
          />
        </RefineFrame>
      </div>
    </div>
  );
}
