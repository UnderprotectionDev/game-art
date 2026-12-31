import type {
  GenerationJob,
  VfxEdit,
  VfxEffect,
  VfxMeasure,
  VfxRecipe,
} from "@gameartcraft/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import { createContext, useContext, useMemo } from "react";
import type { RefObject } from "react";

import { useSettledPreviewInput } from "../../../editor/ui/workspace/use-settled-preview-input";
import type { JobsContext } from "../../../jobs/ui/workspace/types";
import { shownRecipe } from "../../store/draft";
import type { EffectEditorStore } from "../../store/editor";
import { colourName, sameRecipe, untouched } from "../../store/effect";
import { previewOptions } from "../effect-queries";
import type { VfxQueryUtils } from "../effect-queries";
import type { Opening } from "../effect-surface";

interface ShownFrame {
  picture: string | undefined;
  taken?: string;
  brokenLine?: VfxEdit["frames"][number]["brokenLine"];
  measure: VfxMeasure;
}

/** The edit on screen, which can be older than the one asked for. */
export interface EffectPreview {
  state: "untouched" | "updating" | "ready" | "failed";
  /** What was asked for. */
  asked: VfxRecipe;
  /** What the frames show. */
  recipe: VfxRecipe;
  frames: readonly ShownFrame[];
  /** Where the recoloured pixels went, by own colour. */
  recoloured: readonly {
    ownColour: number;
    frames: number[];
    pixels: number;
  }[];
  error?: string;
  retry: () => void;
}

const nowhere: EffectPreview["recoloured"] = [];

export function useEffectPreview(
  vfx: VfxQueryUtils,
  projectId: string,
  effect: VfxEffect,
  store: EffectEditorStore
): EffectPreview {
  const { jobId, resultId, pictures } = effect;
  const asked = useSelector(store, (state) => shownRecipe(state.draft));
  const changed = !sameRecipe(asked, untouched);
  const input = useMemo(
    () => (changed ? { projectId, jobId, resultId, recipe: asked } : undefined),
    [changed, projectId, jobId, resultId, asked]
  );
  const settled = useSettledPreviewInput(input, vfx.previewEdit.key());
  const query = useQuery({
    ...previewOptions(
      vfx,
      settled ?? { projectId, jobId, resultId, recipe: untouched }
    ),
    enabled: settled !== undefined,
    placeholderData: keepPreviousData,
  });
  const original = useMemo(
    () =>
      effect.frames.map(({ picture, measure }): ShownFrame => ({
        picture: pictures[picture],
        measure,
      })),
    [effect.frames, pictures]
  );
  const { data } = query;
  const frames = useMemo(
    () =>
      data?.edit.frames.map(({ picture, taken, ...frame }): ShownFrame => ({
        ...frame,
        picture: data.edit.pictures[picture],
        taken: taken === null ? undefined : data.edit.pictures[taken],
      })),
    [data]
  );
  const retry = () => {
    void query.refetch();
  };
  if (!changed || !data || !frames) {
    const failed = changed && query.isError && settled === input;
    const waiting = failed ? "failed" : "updating";
    return {
      state: changed ? waiting : "untouched",
      asked,
      recipe: untouched,
      frames: original,
      recoloured: nowhere,
      error: failed ? query.error.message : undefined,
      retry,
    };
  }
  return {
    state: sameRecipe(data.recipe, asked) ? "ready" : "updating",
    asked,
    recipe: data.recipe,
    frames,
    recoloured: data.edit.recoloured,
    retry,
  };
}

export interface EffectEditorEnv {
  ctx: JobsContext;
  vfx: VfxQueryUtils;
  job: GenerationJob;
  effect: VfxEffect;
  store: EffectEditorStore;
  /** Shortcuts stop while another page covers it. */
  surface: RefObject<HTMLElement | null>;
  preview: EffectPreview;
  /** The Candidate every edit starts from: "C-4010". */
  base: string;
  source: string;
  saving: { pending: boolean; error?: string; save: () => void };
  onOpen: (opening: Opening) => void;
}

const EffectEditorContext = createContext<EffectEditorEnv | null>(null);
export const EffectEditorProvider = EffectEditorContext.Provider;

export function useEffectEditor() {
  const env = useContext(EffectEditorContext);
  if (env === null) {
    throw new Error("Effect tools need an open effect.");
  }
  return env;
}

export const backgroundName = ({ source }: VfxEffect) =>
  source.background === null ? "clear" : colourName(source.background);
