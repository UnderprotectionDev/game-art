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

export type PreparedPreviewContext = Pick<
  JobsContext,
  "editing" | "projectId" | "reviewed" | "revisions"
>;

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

function previewOptions<T extends Omit<GridPreview, "inputPng">>(
  request: ApplyPixelGridInput | undefined,
  candidate: Candidate | undefined,
  expectedHash?: string
) {
  return {
    input:
      request !== undefined &&
      applyPixelGridInputSchema.safeParse(request).success
        ? request
        : skipToken,
    select: (data: T) => {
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
  } as const;
}
export function preparedOptions(
  ctx: PreparedPreviewContext,
  request: ApplyPixelGridInput | undefined,
  candidate: Candidate | undefined,
  expectedHash?: string
) {
  return ctx.editing.previewPixelGrid.queryOptions(
    previewOptions<GridPreview>(request, candidate, expectedHash)
  );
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
  ctx: PreparedPreviewContext,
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
function usePreparation(
  ctx: PreparedPreviewContext,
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
  return { request, input, inspection, hash: revision?.sha256 };
}

export function usePreparedPreview(
  ctx: PreparedPreviewContext,
  candidate: Candidate | undefined,
  target: Target | undefined,
  enabled = true
) {
  const { request, input, inspection, hash } = usePreparation(
    ctx,
    candidate,
    target,
    enabled
  );
  const query = useQuery(preparedOptions(ctx, request, input, hash));
  return {
    query: inspection.isError ? inspection : query,
    request,
    preview: query.isSuccess ? query.data : undefined,
  };
}

/** The kit stage displays only the target. Leave the full input PNG in the worker. */
export function usePreparedTarget(
  ctx: PreparedPreviewContext,
  candidate: Candidate | undefined,
  target: Target | undefined,
  enabled = true
) {
  const { request, input, inspection, hash } = usePreparation(
    ctx,
    candidate,
    target,
    enabled
  );
  const query = useQuery(
    ctx.editing.previewGridTarget.queryOptions(
      previewOptions(request, input, hash)
    )
  );
  return {
    query: inspection.isError ? inspection : query,
    request,
    preview: query.isSuccess ? query.data : undefined,
  };
}
