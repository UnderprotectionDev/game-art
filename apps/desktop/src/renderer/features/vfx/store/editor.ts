import type { VfxRecipe } from "@gameartcraft/contracts";
import type { Store } from "@tanstack/react-store";

import type { StagePan, StageZoom } from "../../editor/store/editor-store";
import { emptyDraft } from "./draft";
import type { Draft } from "./draft";
import { sameRecipe, untouched } from "./effect";

export type EffectTool = "inspect" | "alpha" | "variant";
export type Compare = "before" | "after" | "split";

export interface EffectEditorState {
  tool: EffectTool;
  /** The Alpha tool explains Cutoff in place of Edge colour. */
  cutoff: boolean;
  prepared: "source" | "prepared" | "both";
  look: "image" | "rim" | "alpha";
  /** Undefined follows the tool. */
  compare?: Compare;
  loops: boolean;
  /** Undefined shows the frame with the most to look at. */
  frame?: number;
  /** Undefined follows the page. */
  zoom?: StageZoom;
  pan?: StagePan;
  stage: { width: number; height: number };
  /** Before is on screen while its key is down. */
  held: boolean;
  draft: Draft;
  leave?: () => void;
}
export type EffectEditorStore = Store<EffectEditorState>;

export function openedEditor(
  tool: EffectTool,
  recipe: VfxRecipe | undefined
): EffectEditorState {
  return {
    tool,
    cutoff: false,
    prepared: "both",
    look: "image",
    loops: true,
    stage: { width: 0, height: 0 },
    held: false,
    draft:
      recipe === undefined || sameRecipe(recipe, untouched)
        ? emptyDraft
        : { ...emptyDraft, pending: recipe },
  };
}

/** A new page starts at its own zoom and place. */
export const turnPage = (
  state: EffectEditorState,
  change: Partial<EffectEditorState>
): EffectEditorState => {
  const { zoom: _zoom, pan: _pan, compare: _compare, ...rest } = state;
  return { ...rest, ...change };
};
