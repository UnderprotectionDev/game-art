import type { Store } from "@tanstack/react-store";

/** Which candidate the user chose and which loop points stand side by side.
 * Nothing here is ever filled in by the app. */
export interface CompareState {
  chosen: string | null;
  past: readonly (string | null)[];
  future: readonly (string | null)[];
  /** Clips picked for the loop point comparison, latest last. */
  marked: readonly string[];
}
export type CompareStore = Store<CompareState>;

export const initialCompare: CompareState = {
  chosen: null,
  past: [],
  future: [],
  marked: [],
};

export function choose(
  state: CompareState,
  chosen: string | null
): CompareState {
  return chosen === state.chosen
    ? state
    : { ...state, chosen, past: [...state.past, state.chosen], future: [] };
}

export function undoChoice(state: CompareState): CompareState {
  const chosen = state.past.at(-1);
  return chosen === undefined
    ? state
    : {
        ...state,
        chosen,
        past: state.past.slice(0, -1),
        future: [state.chosen, ...state.future],
      };
}

export function redoChoice(state: CompareState): CompareState {
  const [chosen, ...future] = state.future;
  return chosen === undefined
    ? state
    : { ...state, chosen, past: [...state.past, state.chosen], future };
}

/** The two clips compared. The chosen one is always one of them; without a
 * choice they are the two marked last. */
export function comparedPair({
  chosen,
  marked,
}: Pick<CompareState, "chosen" | "marked">):
  | readonly [string, string]
  | undefined {
  const other = marked.findLast((id) => id !== chosen);
  const first =
    chosen ?? marked.findLast((id) => id !== chosen && id !== other);
  return other === undefined || first === undefined
    ? undefined
    : [first, other];
}

/** Marks a clip for the comparison, or ends a comparison it is part of. */
export function toggleMark(state: CompareState, id: string): CompareState {
  const active = comparedPair(state)?.includes(id) ?? state.marked.includes(id);
  return {
    ...state,
    marked: active
      ? []
      : [...state.marked.filter((other) => other !== id), id].slice(-2),
  };
}
