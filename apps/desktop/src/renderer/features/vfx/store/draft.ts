import type { VfxRecipe } from "@gameartcraft/contracts";

import { recipeDetail, sameRecipe, untouched } from "./effect";

/** Unsaved edits of one effect. Every recipe is complete, so the last one
 * alone says what is on screen. */
export interface Draft {
  steps: readonly VfxRecipe[];
  undone: readonly VfxRecipe[];
  /** Moved with a slider and not applied. */
  pending?: VfxRecipe;
}

export const emptyDraft: Draft = { steps: [], undone: [] };

const applied = ({ steps }: Draft) => steps.at(-1) ?? untouched;
export const shownRecipe = (draft: Draft) => draft.pending ?? applied(draft);
export const isDirty = (draft: Draft) =>
  !sameRecipe(shownRecipe(draft), untouched);
export const stepCount = ({ steps, pending }: Draft) =>
  steps.length + (pending ? 1 : 0);

export function change(draft: Draft, part: Partial<VfxRecipe>): Draft {
  const next = { ...shownRecipe(draft), ...part };
  if (sameRecipe(next, shownRecipe(draft))) {
    return draft;
  }
  const { pending: _moved, ...rest } = draft;
  return sameRecipe(next, applied(draft)) ? rest : { ...rest, pending: next };
}

export function apply({ steps, undone, pending }: Draft): Draft {
  return pending
    ? { steps: [...steps, pending], undone: [] }
    : { steps, undone };
}

export function undo({ steps, undone, pending }: Draft): Draft {
  const last = pending ?? steps.at(-1);
  if (last === undefined) {
    return { steps, undone };
  }
  return {
    steps: pending ? steps : steps.slice(0, -1),
    undone: [...undone, last],
  };
}

export function redo(draft: Draft): Draft {
  const next = draft.undone.at(-1);
  return next === undefined
    ? draft
    : {
        steps: [...apply(draft).steps, next],
        undone: draft.undone.slice(0, -1),
      };
}

const name = (recipe: VfxRecipe) => recipeDetail(recipe) ?? "reset";

/** What Undo and Redo would change, for their labels. */
export function historyNames({ steps, undone, pending }: Draft) {
  const last = pending ?? steps.at(-1);
  const next = undone.at(-1);
  return { undo: last && name(last), redo: next && name(next) };
}
