import type {
  ApplyPixelGridInput,
  Candidate,
  GridPreview,
} from "@gameartcraft/contracts";
import { hashKey } from "@tanstack/react-query";

type TargetPreview = Omit<GridPreview, "inputPng"> & { inputPng?: string };

/** A prepared target preview and the exact request that produced it. */
export interface PreparedSelection {
  request: ApplyPixelGridInput;
  preview: TargetPreview;
}

/** True only when a preview response belongs to this Candidate and request;
 * a stale or relabelled response is never handed onward for approval. */
export function matchesCandidate(
  preview: TargetPreview,
  candidate: Candidate,
  request: ApplyPixelGridInput
) {
  const input = preview.inputCandidate;
  return (
    input.resultId === candidate.resultId &&
    input.sourceId === candidate.sourceId &&
    input.sha256 === candidate.sha256 &&
    input.imagePath === candidate.imagePath &&
    input.recordPath === candidate.recordPath &&
    input.width === candidate.width &&
    input.height === candidate.height &&
    input.hasAlpha === candidate.hasAlpha &&
    preview.settings.targetSize.width === request.targetSize.width &&
    preview.settings.targetSize.height === request.targetSize.height &&
    preview.settings.inputResultId === request.resultId &&
    preview.source.sourceId === candidate.sourceId &&
    preview.settings.fit === request.fit &&
    preview.settings.alphaThreshold === request.alphaThreshold &&
    preview.settings.guide?.revision.revisionId === request.guideRevisionId &&
    (request.paletteId === null ||
      request.paletteId === preview.settings.palette?.id) &&
    hashKey([preview.settings.manualGrid]) === hashKey([request.manualGrid])
  );
}
