// Throwaway variant harness (delete the whole `_variants` folder when done).
// Opened with `#__variant=<name>`. Main only answers IPC from the page at its
// exact URL, so the hash is read and then dropped; the choice lives here and
// in sessionStorage so a reload keeps it.
import { useSyncExternalStore } from "react";

export const variants = [
  { id: "current", label: "Current" },
  { id: "steady", label: "Steady column" },
  { id: "anchored", label: "Anchored toolbar" },
  { id: "sticky", label: "Sticky selection" },
] as const;

export type VariantId = (typeof variants)[number]["id"];

const storageKey = "__variant.library-inspector";
const listeners = new Set<() => void>();

function parse(value: string | null): VariantId | null {
  return variants.find((entry) => entry.id === value)?.id ?? null;
}

let active: VariantId | null = parse(sessionStorage.getItem(storageKey));

export function setVariant(next: VariantId) {
  active = next;
  sessionStorage.setItem(storageKey, next);
  for (const listener of listeners) {
    listener();
  }
}

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  if (!params.has("__variant")) {
    return;
  }
  const next = parse(params.get("__variant")) ?? "current";
  params.delete("__variant");
  const rest = params.toString();
  history.replaceState(
    null,
    "",
    location.pathname + location.search + (rest === "" ? "" : `#${rest}`)
  );
  setVariant(next);
}

readHash();
window.addEventListener("hashchange", readHash);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** `null` until a `#__variant=` link was opened: the app stays as shipped. */
export function useVariant() {
  return useSyncExternalStore(subscribe, () => active);
}
