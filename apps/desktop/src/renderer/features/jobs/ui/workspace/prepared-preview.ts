import { applyPixelGridInputSchema } from "@gameartcraft/contracts";
import type {
  ApplyPixelGridInput,
  GridPreview,
  PixelGridInspection,
} from "@gameartcraft/contracts";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";

import { matchesCandidate } from "../../../candidates/ui/prepared-selection";
import type { Candidate } from "../job-view-model";
import type { JobsContext } from "./types";

type Target = ApplyPixelGridInput["targetSize"];

/** The automatic preparation every review surface starts from: detected or
 * estimated grid, transparent pad, no palette or alpha override. */
export function defaultRequest(
  projectId: string,
  candidate: Candidate,
  target: Target
): ApplyPixelGridInput {
  return {
    projectId,
    resultId: candidate.resultId,
    targetSize: target,
    manualGrid: null,
    fit: "pad",
    paletteId: null,
    alphaThreshold: null,
  };
}

export function preparedOptions(
  ctx: JobsContext,
  request: ApplyPixelGridInput | undefined,
  candidate: Candidate | undefined,
  expectedHash?: string
) {
  return ctx.editing.previewPixelGrid.queryOptions({
    input:
      request !== undefined &&
      applyPixelGridInputSchema.safeParse(request).success
        ? request
        : skipToken,
    select: (data: GridPreview) => {
      if (
        !candidate ||
        !request ||
        !matchesCandidate(data, candidate, request) ||
        (expectedHash !== undefined && data.targetSha256 !== expectedHash)
      ) {
        throw new Error("Prepared image does not match the selected result.");
      }
      return data;
    },
    networkMode: "always",
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
}

function restoredRequest(
  defaults: ApplyPixelGridInput,
  recipe: PixelGridInspection["startingSettings"]
) {
  return {
    ...defaults,
    manualGrid: recipe?.manualGrid ?? null,
    fit: recipe?.fit ?? "pad",
    alphaThreshold: recipe?.alphaThreshold ?? null,
    guideRevisionId: recipe?.guide?.revision.revisionId,
  };
}

function useRevisionInspection(
  ctx: JobsContext,
  restore: Candidate | undefined
) {
  return useQuery(
    ctx.editing.inspectPixelGrid.queryOptions({
      input: restore
        ? { projectId: ctx.projectId, resultId: restore.resultId }
        : skipToken,
      networkMode: "always",
      retry: false,
      staleTime: Infinity,
      gcTime: 0,
    })
  );
}

/** A local, unsaved target preview. Only a response that belongs to this
 * Candidate and request is returned as `preview`. */
export function usePreparedPreview(
  ctx: JobsContext,
  candidate: Candidate | undefined,
  target: Target | undefined,
  enabled = true
) {
  const saved = useSelector(
    ctx.reviewed,
    (state) => candidate && state[candidate.resultId]
  );
  const revision = candidate && ctx.revisions.get(candidate.resultId);
  // Keep an open approval dialog mounted when its exact preview becomes a Revision.
  const restore =
    revision && saved?.hash !== revision.sha256 ? revision : undefined;
  const inspection = useRevisionInspection(ctx, enabled ? restore : undefined);
  const input = restore ?? candidate;
  let request: ApplyPixelGridInput | undefined;
  if (input && target && enabled && (!restore || inspection.isSuccess)) {
    const defaults = defaultRequest(ctx.projectId, input, target);
    const recipe = inspection.data?.startingSettings;
    request = restore
      ? restoredRequest(defaults, recipe)
      : (saved?.request ?? defaults);
  }
  const query = useQuery(
    preparedOptions(ctx, request, input, revision?.sha256)
  );
  return {
    query: inspection.isError ? inspection : query,
    request,
    preview: query.isSuccess ? query.data : undefined,
  };
}

/** Largest whole zoom that keeps the prepared image inside `limit` px. */
export function fittingZoom(target: Target, limit: number, zooms: number[]) {
  const longest = Math.max(target.width, target.height);
  return zooms.findLast((zoom) => longest * zoom <= limit) ?? zooms[0] ?? 1;
}
