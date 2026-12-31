import type { VfxEffectInput, VfxRecipe } from "@gameartcraft/contracts";
import { queryOptions } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

export type VfxQueryUtils = CoreQueryUtils["vfx"];

const local = { networkMode: "always", retry: false } as const;

export const candidatesOptions = (
  vfx: VfxQueryUtils,
  projectId: string,
  jobId: string
) => vfx.candidates.queryOptions({ input: { projectId, jobId }, ...local });

/** Saved pixels never change under one id. */
export const effectOptions = (vfx: VfxQueryUtils, input: VfxEffectInput) =>
  vfx.open.queryOptions({
    input,
    ...local,
    staleTime: Number.POSITIVE_INFINITY,
  });

/** Keeps the recipe with its pixels, so the page can say which one it shows
 * while a newer one is on its way. */
export const previewOptions = (
  vfx: VfxQueryUtils,
  input: VfxEffectInput & { recipe: VfxRecipe }
) =>
  queryOptions({
    ...local,
    queryKey: [...vfx.previewEdit.key({ input }), "with-recipe"],
    queryFn: async () => ({
      recipe: input.recipe,
      edit: await vfx.previewEdit.call(input),
    }),
    staleTime: Number.POSITIVE_INFINITY,
    // Each holds eight pictures, and a slider asks for many.
    gcTime: 30_000,
  });
