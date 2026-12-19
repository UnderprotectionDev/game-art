// Library inspector column variants (primary axis: Structure).
// Only LibraryBrowser imports this file; nothing imports the picker directly.
import { EyeOffIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import type { LibraryItem, LibraryState } from "../../library/ui/library-state";
import { VariantPicker } from "./picker";
import { useVariant } from "./variant-store";
import type { VariantId } from "./variant-store";

interface BrowserModel {
  selected: LibraryItem | undefined;
  items: LibraryItem[];
  visibleGroups: { items: LibraryItem[] }[];
  text: string;
  ready: boolean;
  inspecting: boolean;
  state: LibraryState;
  update: (next: Partial<LibraryState>) => void;
}

export interface InspectorVariant {
  id: VariantId;
  /** Overrides whether the workbench reserves the inspector column. */
  column?: boolean;
  wrap: (inspector: ReactNode) => ReactNode;
  empty: ReactNode;
  picker: ReactNode;
}

const idOf = (item: LibraryItem) => item.candidate.resultId;

/** Steady column: the column stays; with nothing selected it says so. */
function SteadyEmpty({ model }: { model: BrowserModel }) {
  const searching = model.ready && model.text !== "";
  let hint = "Select an Asset in the gallery to see its image and details.";
  if (!model.ready) {
    hint = "Assets appear here once the saved catalog is open.";
  } else if (searching) {
    hint = "No Asset matches this search. Clear it to pick one again.";
  } else if (model.items.length === 0) {
    hint = "Approve a Candidate or import a PNG to see it here.";
  }
  return (
    <aside
      className="library-inspector variant-steady-empty"
      aria-label="Selected result"
    >
      <div className="library-inspector-body">
        <div className="library-inspector-preview" aria-hidden="true" />
        <div className="variant-steady-copy">
          <h2>No Asset selected</h2>
          <p>{hint}</p>
        </div>
      </div>
    </aside>
  );
}

/** Sticky selection: the last shown item stays while a search hides it. */
function useStickySelection(model: BrowserModel, on: boolean) {
  const [last, setLast] = useState<LibraryItem>();
  const visible = new Set(
    model.visibleGroups.flatMap((group) => group.items.map(idOf))
  );
  const previous =
    last === undefined
      ? undefined
      : model.items.find((item) => idOf(item) === idOf(last));
  const chosen = model.state.selectedId;
  let shown = model.selected;
  let hidden = false;
  if (on && previous !== undefined && !model.inspecting) {
    const keepHidden =
      model.text !== "" &&
      !visible.has(idOf(previous)) &&
      (chosen === undefined ||
        chosen === idOf(previous) ||
        !visible.has(chosen));
    if (keepHidden) {
      shown = previous;
      hidden = true;
    } else if (chosen === undefined && visible.has(idOf(previous))) {
      shown = previous;
    }
  }
  // Items are rebuilt every render, so compare ids, not objects.
  if (
    on &&
    shown !== undefined &&
    (last === undefined || idOf(shown) !== idOf(last))
  ) {
    setLast(shown);
  }
  return { shown, hidden };
}

function StickyCell({ inspector }: { inspector: ReactNode }) {
  return (
    <div className="variant-sticky-cell">
      <output className="variant-sticky-note">
        <EyeOffIcon aria-hidden="true" />
        Hidden by the search · still selected
      </output>
      {inspector}
    </div>
  );
}

export function useInspectorVariant<Model extends BrowserModel>(
  base: Model
): { model: Model; variant?: InspectorVariant } {
  const id = useVariant();
  const sticky = useStickySelection(base, id === "sticky");
  if (id === null) {
    return { model: base };
  }
  const model = id === "sticky" ? { ...base, selected: sticky.shown } : base;
  const picker = <VariantPicker active={id} />;
  const steady = id === "steady" && !model.inspecting;
  return {
    model,
    variant: {
      id,
      column: steady ? true : undefined,
      wrap: (inspector): ReactNode =>
        sticky.hidden && id === "sticky" ? (
          <StickyCell inspector={inspector} />
        ) : (
          inspector
        ),
      empty:
        steady && model.selected === undefined ? (
          <SteadyEmpty model={model} />
        ) : null,
      picker,
    },
  };
}
