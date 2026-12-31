import type {
  VfxEffectInput,
  VfxRecipe,
  VfxSendPreviewInput,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { queryOptions, skipToken } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

export type VfxQueryUtils = CoreQueryUtils["vfx"];

const local = { networkMode: "always", retry: false } as const;

export const candidatesOptions = (
  vfx: VfxQueryUtils,
  projectId: string,
  jobId: string
) => vfx.candidates.queryOptions({ input: { projectId, jobId }, ...local });

/** What a request sends. Nothing is asked without an input. */
export const sendPreviewOptions = (
  vfx: Pick<VfxQueryUtils, "sendPreview">,
  input: VfxSendPreviewInput | undefined
) => vfx.sendPreview.queryOptions({ input: input ?? skipToken, ...local });

/** True when the AI's picture has no frames to cut. Reading it again gives
 * the same answer. */
export const sheetInvalid = (error: unknown) =>
  error instanceof ORPCError && error.code === "SHEET_INVALID";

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
