// Variant picker (see the variant skill's picker.md). Deliberately outside the
// design system: own dark surface, system font, no project tokens.
import { useEffect, useRef, useState } from "react";

import { variants } from "./variant-store";
import type { VariantId } from "./variant-store";

function choose(id: VariantId) {
  location.hash = `__variant=${id}`;
}

function typing(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

export function VariantPicker({ active }: { active: VariantId }) {
  const [hidden, setHidden] = useState(false);
  const list = useRef<HTMLElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        typing(event.target)
      ) {
        return;
      }
      if (event.key === "h" || event.key === "H") {
        setHidden((value) => !value);
        return;
      }
      // The gallery uses arrow keys for its own tiles, so arrows only step
      // variants when focus is on the page itself or inside the picker.
      const onPicker =
        event.target === document.body ||
        (event.target instanceof Node &&
          list.current?.contains(event.target) === true);
      let step = 0;
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        step = 1;
      } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        step = -1;
      }
      if (step === 0 || !onPicker) {
        return;
      }
      event.preventDefault();
      const index = variants.findIndex((entry) => entry.id === active);
      const next = variants.at((index + step) % variants.length);
      if (next !== undefined) {
        choose(next.id);
        requestAnimationFrame(() => {
          list.current
            ?.querySelector<HTMLButtonElement>(`[data-variant="${next.id}"]`)
            ?.focus();
          list.current
            ?.querySelector('[aria-pressed="true"]')
            ?.scrollIntoView({ block: "nearest" });
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [active]);
  return (
    <div className="variant-dock" hidden={hidden}>
      <nav ref={list} className="variant-picker" aria-label="Variants">
        <fieldset
          className="variant-picker-group"
          aria-labelledby="variants-structure"
        >
          <span className="variant-picker-heading" id="variants-structure">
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
            Structure
          </span>
          {variants.map((entry) => (
            <button
              key={entry.id}
              type="button"
              data-variant={entry.id}
              aria-pressed={entry.id === active}
              onClick={() => {
                choose(entry.id);
              }}
            >
              {entry.label}
            </button>
          ))}
        </fieldset>
      </nav>
      <div className="variant-picker-select">
        <select
          aria-label="Variant"
          value={active}
          onChange={(event) => {
            const next = variants.find(
              (entry) => entry.id === event.target.value
            );
            if (next !== undefined) {
              choose(next.id);
            }
          }}
        >
          <optgroup label="Structure">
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
