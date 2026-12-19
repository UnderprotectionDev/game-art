// Throwaway variant harness for the Image Editor tool dock (delete the whole
// `_variants/editor-dock` folder when a variant is promoted or dropped).
// Opened with `#__variant=<id>` (add `&__hide` to start with the picker
// hidden; H toggles it). Main only answers IPC from the page at its exact
// URL, so the hash is read and dropped; the choice lives here and in
// sessionStorage. Names this harness does not know are left for others.
/// <reference types="vite/client" />
import { useEffect, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";

import "./picker.css";
import "./variants.css";

const axis = "Structure";
const variants = [
  { id: "current", label: "Current" },
  { id: "compact", label: "Compact" },
  { id: "dock-row", label: "Dock row" },
  { id: "scroller", label: "Scroller" },
] as const;
type VariantId = (typeof variants)[number]["id"];

const storageKey = "__variant.editor-dock";
const listeners = new Set<() => void>();
const parse = (value: string | null): VariantId | null =>
  variants.find((entry) => entry.id === value)?.id ?? null;

let active: VariantId | null = null;
let hidden = false;

function emit() {
  for (const listener of listeners) {
    listener();
  }
}
function setVariant(next: VariantId) {
  active = next;
  sessionStorage.setItem(storageKey, next);
  emit();
}
function setHidden(next: boolean) {
  hidden = next;
  emit();
}

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const next = parse(params.get("__variant"));
  if (next === null) {
    return;
  }
  hidden = params.has("__hide");
  params.delete("__variant");
  params.delete("__hide");
  const rest = params.toString();
  history.replaceState(
    null,
    "",
    location.pathname + location.search + (rest === "" ? "" : `#${rest}`)
  );
  setVariant(next);
}

if (typeof window !== "undefined") {
  active = parse(sessionStorage.getItem(storageKey));
  readHash();
  // Capture listeners run first, before other harnesses drop the hash.
  window.addEventListener("hashchange", readHash, { capture: true });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const activeSnapshot = () => active;
const hiddenSnapshot = () => hidden;

// Scroller: a vertical wheel scrolls the one-row dock sideways.
function scrollDockSideways(event: WheelEvent) {
  const { target } = event;
  const dock =
    target instanceof Element
      ? target.closest('.editor-dock[data-variant="scroller"]')
      : null;
  if (
    dock === null ||
    dock.scrollWidth <= dock.clientWidth ||
    Math.abs(event.deltaY) <= Math.abs(event.deltaX)
  ) {
    return;
  }
  dock.scrollLeft += event.deltaY;
  event.preventDefault();
}

// Scroller: a focused tile that only peeks is brought fully into view, clear
// of the edge fade (Chromium skips focus scrolling for partly visible tiles).
function revealFocusedTile(event: FocusEvent) {
  const { target } = event;
  if (
    target instanceof HTMLElement &&
    target.closest('.editor-dock[data-variant="scroller"]') !== null
  ) {
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

const Arrow = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    width="12"
    height="12"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 3v4a3 3 0 0 0 3 3h7" />
    <path d="m10 7 3 3-3 3" />
  </svg>
);

// The active button stays in view inside the list.
const keepInView = (node: HTMLButtonElement | null) => {
  node?.scrollIntoView({ block: "nearest" });
};

function Picker() {
  const current = useSyncExternalStore(subscribe, activeSnapshot) ?? "current";
  const isHidden = useSyncExternalStore(subscribe, hiddenSnapshot);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { target } = event;
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        (target instanceof HTMLElement &&
          (target.isContentEditable ||
            ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)))
      ) {
        return;
      }
      const index = variants.findIndex((entry) => entry.id === current);
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        setVariant(variants[(index + 1) % variants.length].id);
        event.preventDefault();
      } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        setVariant(
          variants[(index - 1 + variants.length) % variants.length].id
        );
        event.preventDefault();
      } else if (event.key === "h" || event.key === "H") {
        setHidden(!isHidden);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [current, isHidden]);

  return (
    <div className="variant-page" data-hidden={isHidden || undefined}>
      <nav className="variant-picker" aria-label="Variants" hidden={isHidden}>
        <fieldset
          className="variant-picker-group"
          aria-labelledby="variants-editor-dock-structure"
        >
          <span
            className="variant-picker-heading"
            id="variants-editor-dock-structure"
          >
            <Arrow />
            {axis}
          </span>
          {variants.map((entry) => (
            <button
              key={entry.id}
              type="button"
              data-variant={entry.id}
              aria-pressed={entry.id === current}
              ref={entry.id === current ? keepInView : undefined}
              onClick={() => {
                setVariant(entry.id);
              }}
            >
              {entry.label}
            </button>
          ))}
        </fieldset>
      </nav>
      <div className="variant-picker-select" hidden={isHidden}>
        <select
          aria-label="Variant"
          value={current}
          onChange={(event) => {
            const next = parse(event.target.value);
            if (next !== null) {
              setVariant(next);
            }
          }}
        >
          <optgroup label={axis}>
            {variants.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </optgroup>
        </select>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          width="12"
          height="12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m4 6 4 4 4-4" />
        </svg>
      </div>
    </div>
  );
}

// The picker lives in its own root beside the app, once a link asked for it.
let picker: Root | undefined;
function showPicker() {
  if (picker !== undefined) {
    return;
  }
  const host = document.createElement("div");
  document.body.append(host);
  picker = createRoot(host);
  picker.render(<Picker />);
}

/** The dock's `data-variant`; undefined unless a `#__variant=` link chose one. */
export function useDockVariant() {
  const id = useSyncExternalStore(subscribe, activeSnapshot);
  useEffect(() => {
    if (id !== null) {
      showPicker();
    }
  }, [id]);
  useEffect(() => {
    document.addEventListener("wheel", scrollDockSideways, { passive: false });
    document.addEventListener("focusin", revealFocusedTile);
    return () => {
      document.removeEventListener("wheel", scrollDockSideways);
      document.removeEventListener("focusin", revealFocusedTile);
    };
  }, []);
  return id === null || id === "current" ? undefined : id;
}
