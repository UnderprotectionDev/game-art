import type { ComponentType } from "react";

export type LabKind = "free" | "substitute" | "gsap" | "paid" | "own";

export interface LabMeta {
  title: string;
  kind: LabKind;
  /** Where the code comes from (registry, CLI command, demo URL or "own"). */
  source: string;
  /** Reference frames under /lab-refs for paid recreations. */
  refs?: string[];
  /** One line on what the demo shows. */
  note?: string;
}

interface LabModule {
  default: ComponentType;
  meta: LabMeta;
}

const modules = import.meta.glob<LabModule>("./demos/*.lab.tsx", {
  eager: true,
});

export interface LabEntry extends LabMeta {
  slug: string;
  Demo: ComponentType;
}

const ORDER: LabKind[] = ["free", "substitute", "gsap", "paid", "own"];

export const labEntries: LabEntry[] = Object.entries(modules)
  .map(([path, mod]) => {
    const file = path.split("/").at(-1) ?? path;
    return {
      ...mod.meta,
      slug: file.replace(".lab.tsx", ""),
      Demo: mod.default,
    };
  })
  .toSorted(
    (a, b) =>
      ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) ||
      a.title.localeCompare(b.title)
  );

export function findLabEntry(slug: string) {
  return labEntries.find((entry) => entry.slug === slug);
}
