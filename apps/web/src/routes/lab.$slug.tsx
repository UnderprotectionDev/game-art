import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { Suspense, useState } from "react";

import { findLabEntry } from "@/features/lab/lab-registry";

function LabDemoPage() {
  const { slug } = Route.useParams();
  const entry = findLabEntry(slug);
  const [run, setRun] = useState(0);
  if (!entry) {
    return <p className="p-8 text-neutral-400">Unknown lab entry: {slug}</p>;
  }
  const { Demo } = entry;
  const loading = <p className="text-neutral-500">Loading demo…</p>;
  return (
    <div className="p-8">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs tracking-wide text-neutral-500 uppercase">
            {entry.kind}
          </p>
          <h1 className="text-2xl font-semibold">{entry.title}</h1>
          <p className="mt-1 text-sm text-neutral-400">{entry.source}</p>
          {entry.note !== undefined && entry.note !== "" ? (
            <p className="mt-1 max-w-prose text-sm text-neutral-300">
              {entry.note}
            </p>
          ) : null}
        </div>
        <button
          className="rounded border border-neutral-600 px-3 py-1 text-sm hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-200"
          onClick={() => {
            setRun((n) => n + 1);
          }}
          type="button"
        >
          Replay
        </button>
      </header>
      <ClientOnly fallback={loading}>
        <Suspense fallback={loading}>
          <Demo key={run} />
        </Suspense>
      </ClientOnly>
      {entry.refs !== undefined && entry.refs.length > 0 ? (
        <section className="mt-10">
          <h2 className="mb-2 text-sm tracking-wide text-neutral-400 uppercase">
            Reference frames
          </h2>
          <div className="grid gap-3 md:grid-cols-3">
            {entry.refs.map(({ file, src }) => (
              <img
                alt={`Reference frame ${file.split("/").at(-1) ?? ""}`}
                className="w-full rounded border border-neutral-800"
                key={file}
                loading="lazy"
                src={src}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export const Route = createFileRoute("/lab/$slug")({
  component: LabDemoPage,
  head: async ({ params }) => {
    const registry = await import("@/features/lab/lab-registry");
    return {
      meta: [
        {
          title: `${registry.findLabEntry(params.slug)?.title ?? "Lab"} · Lab`,
        },
      ],
    };
  },
});
