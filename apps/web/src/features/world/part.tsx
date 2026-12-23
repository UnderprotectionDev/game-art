import { lazy, Suspense } from "react";
import type { ComponentType } from "react";

import { firstSign } from "./first-sign";
import type { rest } from "./rest";

type PartName = keyof typeof rest;

let waiting: Promise<typeof rest> | null = null;
async function loadRest() {
  await firstSign();
  const loaded = await import("./rest");
  return loaded.rest;
}

// The server writes every part into the page, so it reads without scripts.
const written = import.meta.env.SSR ? await import("./rest") : null;

function componentOf(name: PartName): ComponentType {
  return (
    written?.rest[name] ??
    lazy(async () => {
      waiting ??= loadRest();
      const parts = await waiting;
      return { default: parts[name] };
    })
  );
}

/**
 * A part of the page that is there as plain HTML and starts to work once the
 * visitor moves. Make it outside a component: an element that changes would
 * have to be alive at once.
 */
export function part(name: PartName) {
  const Part = componentOf(name);
  return (
    <Suspense fallback={null}>
      <Part />
    </Suspense>
  );
}
