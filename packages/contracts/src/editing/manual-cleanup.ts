import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict, optionalActionId } from "../action-id";
import { resultMetadataSchema } from "../assets/candidate";
import { importedSourceInputSchema } from "../assets/import-png";

const coordinate = z.number().int().min(0).max(16_383);
const point = z.strictObject({ x: coordinate, y: coordinate });
// One drag can leave and re-enter the image. Only consecutive in-image
// paths are connected; all of them are undone as a single stroke.
const paths = z.array(z.array(point).min(1).max(4096)).min(1).max(4096);
export const cleanupBrushSizeSchema = z.number().int().min(1).max(256);
const clipEdge = z.number().int().min(0).max(16_384);
const clip = z
  .strictObject({
    left: clipEdge,
    top: clipEdge,
    right: clipEdge,
    bottom: clipEdge,
  })
  .refine((bounds) => bounds.left < bounds.right && bounds.top < bounds.bottom);
const brushStroke = z.strictObject({
  size: cleanupBrushSizeSchema,
  paths,
  clip: clip.optional(),
});
// Legacy one-pixel requests and their saved recipes retain their original shape.
const stroke = z.union([brushStroke, paths]);
/** Draft size accepted by the core. Editors check it before adding a stroke so
 * an oversized draft reports PROCESSING_LIMIT instead of a transport failure. */
export function cleanupDraftWithinLimits(strokes: z.infer<typeof stroke>[]) {
  const points = strokes
    .flatMap((entry) => (Array.isArray(entry) ? entry : entry.paths))
    .reduce((sum, path) => sum + path.length, 0);
  return strokes.length <= 256 && points <= 4096;
}
export const cleanupInputSchema = importedSourceInputSchema.extend({
  strokes: z.array(stroke).max(256).refine(cleanupDraftWithinLimits),
});
export const saveCleanupInputSchema = z.strictObject({
  actionId: optionalActionId,
  input: cleanupInputSchema,
  expectedSha256: resultMetadataSchema.shape.sha256,
});
const dimension = z.number().int().min(1).max(16_384);
const metadata = z.strictObject({
  width: dimension,
  height: dimension,
  sha256: resultMetadataSchema.shape.sha256,
  strokeCount: z.number().int().min(0).max(256),
});
const preview = metadata.extend({
  png: z.string().startsWith("data:image/png;base64,"),
});
/** Eraser and Palette remap edit pixel art at its target size. */
export const preparationRequired = {
  message: "This image still needs its target size. Set it in Grid first.",
};
export const cleanupErrors = {
  ACTION_CONFLICT: actionConflict,
  PROJECT_REQUIRED: { message: "Open the project first." },
  ARTIFACT_UNAVAILABLE: {
    message:
      "The saved image is missing or damaged. Put its file back, then try again.",
  },
  PREPARATION_REQUIRED: preparationRequired,
  INVALID_STROKE: {
    message: "A stroke is empty, has an invalid size or is outside the image.",
  },
  NOTHING_TO_UNDO: { message: "There is no stroke to undo." },
  PROCESSING_LIMIT: {
    message: "The image or draft exceeds the local processing budget.",
  },
  STALE_PREVIEW: { message: "The preview changed; review it again." },
  WRITE_FAILED: { message: "Could not save the cleanup result." },
};
export const cleanupErrorSchema = z.enum([
  "ACTION_CONFLICT",
  "PROJECT_REQUIRED",
  "ARTIFACT_UNAVAILABLE",
  "PREPARATION_REQUIRED",
  "INVALID_STROKE",
  "NOTHING_TO_UNDO",
  "PROCESSING_LIMIT",
  "STALE_PREVIEW",
  "WRITE_FAILED",
]);
const err = z.strictObject({ Err: cleanupErrorSchema });
export const cleanupPreviewMetadataResultSchema = z.union([
  z.strictObject({ Ok: metadata }),
  err,
]);
export const cleanupPreviewResultSchema = z.union([
  z.strictObject({ Ok: preview }),
  err,
]);
export const cleanupResultSchema = z.union([
  z.strictObject({ Ok: resultMetadataSchema }),
  err,
]);
export const cleanupListResultSchema = z.union([
  z.strictObject({ Ok: z.array(resultMetadataSchema) }),
  err,
]);

export type CleanupPoint = z.infer<typeof point>;
export type CleanupStroke = z.infer<typeof stroke>;
export type CleanupBrushStroke = z.infer<typeof brushStroke>;
export type CleanupClip = z.infer<typeof clip>;
export type CleanupInput = z.infer<typeof cleanupInputSchema>;
export type SaveCleanupInput = z.infer<typeof saveCleanupInputSchema>;
export type CleanupPreview = z.infer<typeof preview>;
export type CleanupPreviewResult = z.infer<typeof cleanupPreviewResultSchema>;
export type CleanupResult = z.infer<typeof cleanupResultSchema>;
export type CleanupListResult = z.infer<typeof cleanupListResultSchema>;

export const cleanupContract = {
  previewCleanup: oc
    .errors(cleanupErrors)
    .input(cleanupInputSchema)
    .output(preview),
  undoCleanup: oc
    .errors(cleanupErrors)
    .input(cleanupInputSchema)
    .output(preview),
  applyCleanup: oc
    .errors(cleanupErrors)
    .input(saveCleanupInputSchema)
    .output(resultMetadataSchema),
  listCleanupResults: oc
    .errors(cleanupErrors)
    .input(importedSourceInputSchema)
    .output(z.array(resultMetadataSchema)),
};
