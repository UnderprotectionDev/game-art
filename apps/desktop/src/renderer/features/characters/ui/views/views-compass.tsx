import type { Facing } from "@gameartcraft/contracts";
import { useRef, useState } from "react";

import { compassRows, facingRing, facingWords } from "./view-words";
import { facingAfterKey } from "./views-keys";

import "./views-compass.css";

const noFacings: readonly Facing[] = [];

/** The eight facings as buttons, or as one picture when nothing can be picked. */
export function Compass({
  selected,
  onToggle,
  disabled = noFacings,
  label,
}: {
  selected: readonly Facing[];
  onToggle?: (facing: Facing) => void;
  disabled?: readonly Facing[];
  label: string;
}) {
  const buttons = useRef(new Map<Facing, HTMLButtonElement>());
  const [focused, setFocused] = useState<Facing | null>(null);
  const entry =
    focused ??
    selected[0] ??
    facingRing.find((facing) => !disabled.includes(facing)) ??
    "n";
  const cells = compassRows.flat();
  if (onToggle === undefined) {
    const names = selected.map((facing) => facingWords[facing].name).join(", ");
    return (
      <div
        className="views-compass"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- One picture made of eight cells, with no image file.
        role="img"
        aria-label={`${label}: ${names}`}
      >
        {cells.map((facing) => (
          <span
            key={facing ?? "middle"}
            data-selected={facing !== null && selected.includes(facing)}
          >
            {facing !== null && facingWords[facing].short}
          </span>
        ))}
      </div>
    );
  }
  return (
    <fieldset className="views-compass" aria-label={label}>
      {cells.map((facing) =>
        facing === null ? (
          <span key="middle" />
        ) : (
          <button
            key={facing}
            type="button"
            ref={(button) => {
              if (button !== null) {
                buttons.current.set(facing, button);
              }
            }}
            aria-label={facingWords[facing].name}
            aria-pressed={selected.includes(facing)}
            aria-disabled={disabled.includes(facing) || undefined}
            data-selected={selected.includes(facing)}
            tabIndex={facing === entry ? 0 : -1}
            onFocus={() => {
              setFocused(facing);
            }}
            onBlur={() => {
              setFocused(null);
            }}
            onKeyDown={(event) => {
              const next = facingAfterKey(facing, event.key);
              if (next !== undefined) {
                event.preventDefault();
                buttons.current.get(next)?.focus();
              }
            }}
            onClick={() => {
              if (!disabled.includes(facing)) {
                onToggle(facing);
              }
            }}
          >
            {facingWords[facing].short}
          </button>
        )
      )}
    </fieldset>
  );
}
