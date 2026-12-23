import { lazy, Suspense } from "react";
import type { ComponentType } from "react";

import type { rest } from "./rest";

type PartName = keyof typeof rest;

/** Signs that the visitor is about to leave the opening screen. */
const SIGNS = [
  "wheel",
  "touchstart",
  "pointermove",
  "pointerdown",
  "keydown",
  "focusin",
];
/** Without any sign the rest still comes alive. */
const LONGEST = 30_000;

async function firstSign() {
  if (scrollY > 0 || location.hash !== "") {
    return;
  }
  // oxlint-disable-next-line promise/avoid-new -- Events have no promise of their own.
  await new Promise<void>((resolve) => {
    const controller = new AbortController();
    const { signal } = controller;
    const go = () => {
      controller.abort();
      resolve();
    };
    const scroll = () => {
      // Setting up the scroll effects fires this event at the very top too.
      if (scrollY > 0) {
        go();
      }
    };
    window.addEventListener("scroll", scroll, { passive: true, signal });
    for (const sign of SIGNS) {
      window.addEventListener(sign, go, { passive: true, signal });
    }
    window.setTimeout(go, LONGEST);
  });
}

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
