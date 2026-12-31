import type { VfxRecipe } from "@gameartcraft/contracts";
import { Kbd } from "@gameartcraft/ui/components/kbd";
import { useSelector } from "@tanstack/react-store";

import { editorShortcuts } from "../../../../shortcuts";
import {
  ActionButton,
  InspectorActions,
  InspectorSection,
} from "../../../editor/ui/workspace/inspector-kit";
import { apply, change, shownRecipe } from "../../store/draft";
import { sameRecipe } from "../../store/effect";
import { useEffectEditor } from "./effect-editor-env";

export function HoldBefore() {
  return (
    <InspectorSection>
      <p className="vfx-hold">
        <Kbd>{editorShortcuts.before}</Kbd>
        Hold to see before
      </p>
    </InspectorSection>
  );
}

export function useApply() {
  const { store, effect, preview, saving } = useEffectEditor();
  const pending = useSelector(
    store,
    (state) => state.draft.pending !== undefined
  );
  return {
    label: `Apply to all ${effect.frames.length}`,
    disabled: !pending || preview.state !== "ready" || saving.pending,
    handleApply: () => {
      store.setState((state) => ({ ...state, draft: apply(state.draft) }));
    },
  };
}

/** Reset puts back this tool's settings only. */
export function DraftActions({ reset }: { reset: Partial<VfxRecipe> }) {
  const { store, saving } = useEffectEditor();
  const changed = useSelector(store, ({ draft }) => {
    const shown = shownRecipe(draft);
    return !sameRecipe(shown, { ...shown, ...reset });
  });
  const applying = useApply();
  return (
    <InspectorActions>
      <ActionButton
        variant="secondary"
        disabled={!changed || saving.pending}
        onClick={() => {
          store.setState((state) => ({
            ...state,
            draft: change(state.draft, reset),
          }));
        }}
      >
        Reset
      </ActionButton>
      <ActionButton disabled={applying.disabled} onClick={applying.handleApply}>
        {applying.label}
      </ActionButton>
    </InspectorActions>
  );
}
