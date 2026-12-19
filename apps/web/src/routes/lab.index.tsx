import { createFileRoute, Link } from "@tanstack/react-router";

import { labEntries } from "@/features/lab/lab-registry";
import type { LabKind } from "@/features/lab/lab-registry";

const KIND_LABEL: Record<LabKind, string> = {
  free: "Free (upstream code)",
  substitute: "Free substitutes for code-less picks",
  gsap: "GSAP demos and plugins",
  paid: "Paid recreations (from references)",
  own: "Own components",
};

const KINDS: LabKind[] = ["free", "substitute", "gsap", "paid", "own"];

function LabIndex() {
  return (
    <div className="space-y-8 p-8">
      <h1 className="text-2xl font-semibold">Component lab</h1>
      {KINDS.map((kind) => {
        const entries = labEntries.filter((entry) => entry.kind === kind);
        if (entries.length === 0) {
          return null;
        }
        return (
          <section key={kind}>
            <h2 className="mb-2 text-sm tracking-wide text-neutral-400 uppercase">
              {KIND_LABEL[kind]} · {entries.length}
            </h2>
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {entries.map((entry) => (
                <li key={entry.slug}>
                  <Link
                    className="block rounded border border-neutral-800 p-3 hover:border-neutral-500"
                    params={{ slug: entry.slug }}
                    to="/lab/$slug"
                  >
                    <span className="block font-medium">{entry.title}</span>
                    <span className="block text-xs text-neutral-400">
                      {entry.source}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export const Route = createFileRoute("/lab/")({ component: LabIndex });
