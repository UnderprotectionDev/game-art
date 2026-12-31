import { vfxRecipeSchema } from "@gameartcraft/contracts";
import type { VfxRecipe } from "@gameartcraft/contracts";
import { useForm } from "@tanstack/react-form";

import { emptyDraft, shownRecipe } from "../../store/draft";
import { sameRecipe, untouched } from "../../store/effect";

export function useEffectRecipeForm(
  initialRecipe: VfxRecipe | undefined,
  save: (recipe: VfxRecipe) => Promise<void>
) {
  return useForm({
    defaultValues: {
      draft:
        initialRecipe === undefined || sameRecipe(initialRecipe, untouched)
          ? emptyDraft
          : { ...emptyDraft, pending: initialRecipe },
    },
    validators: {
      onSubmit: ({ value }) =>
        vfxRecipeSchema.safeParse(shownRecipe(value.draft)).error?.issues[0]
          ?.message,
    },
    onSubmit: async ({ value }) => {
      await save(shownRecipe(value.draft));
    },
  });
}

export type EffectRecipeForm = ReturnType<typeof useEffectRecipeForm>;
