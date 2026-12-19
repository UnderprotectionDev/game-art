import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useState } from "react";

import { labEntries } from "@/features/lab/lab-registry";
import { MotionPolicy } from "@/features/product/ui/components/motion-stop-button/motion-policy";
import { MotionStopButton } from "@/features/product/ui/components/motion-stop-button/motion-stop-button";
import {
  setReducedMotionOverride,
  usePrefersReducedMotion,
} from "@/features/product/ui/motion/motion-control";

function LabControls() {
  const isReduced = usePrefersReducedMotion();
  const [, force] = useState(0);
  return (
    <div className="flex flex-wrap gap-2 text-xs">
      <MotionStopButton label="Stop motion" />
      <button
        className="rounded border border-neutral-600 px-2 py-1 hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-200"
        onClick={() => {
          setReducedMotionOverride(!isReduced);
          force((n) => n + 1);
        }}
        type="button"
        aria-pressed={isReduced}
      >
        Reduced motion: {isReduced ? "on" : "off"}
      </button>
    </div>
  );
}

function LabLayout() {
  return (
    <div className="flex min-h-dvh bg-neutral-950 text-neutral-100">
      <nav
        aria-label="Lab components"
        className="sticky top-0 h-dvh w-60 shrink-0 overflow-y-auto border-r border-neutral-800 p-3 text-sm"
      >
        <Link className="mb-3 block font-semibold" to="/lab">
          Lab
        </Link>
        <LabControls />
        <ul className="mt-4 space-y-0.5">
          {labEntries.map((entry) => (
            <li key={entry.slug}>
              <Link
                activeProps={{ className: "bg-neutral-800 text-white" }}
                className="block rounded px-2 py-1 text-neutral-400 hover:text-white"
                params={{ slug: entry.slug }}
                to="/lab/$slug"
              >
                <span className="mr-1 text-[10px] text-neutral-500 uppercase">
                  {entry.kind}
                </span>
                {entry.title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <main className="min-w-0 flex-1">
        <MotionPolicy>
          <Outlet />
        </MotionPolicy>
      </main>
    </div>
  );
}

export const Route = createFileRoute("/lab")({
  component: LabLayout,
  head: () => ({ meta: [{ title: "Lab · GameArtCraft" }] }),
});
