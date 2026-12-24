import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict, optionalActionId } from "../action-id";
import { resultMetadataSchema } from "../assets/candidate";
import {
  importedSourceInputSchema,
  projectAssetsInputSchema,
} from "../assets/import-png";

const byte = z.number().int().min(0).max(255);
const method = z.union([
  z.enum(["auto", "nativeAlpha"]),
  z.strictObject({
    chromaKey: z.strictObject({
      color: z.tuple([byte, byte, byte]),
      tolerance: byte,
      removePieces: z.boolean().optional(),
    }),
  }),
]);
const profile = z.enum(["singleObject", "preserveGradients"]);
export const applyBackgroundInputSchema = importedSourceInputSchema.extend({
  method,
  profile,
});
export const alphaThresholdInputSchema = importedSourceInputSchema.extend({
  threshold: byte,
});
const alpha = z.strictObject({
  hasTransparency: z.boolean(),
  hasPartialAlpha: z.boolean(),
  hasVisiblePixels: z.boolean(),
});
const inspection = alpha.extend({
  backgroundPrepared: z.literal(true).optional(),
  threshold: byte.optional(),
  sampleColor: z.tuple([byte, byte, byte]).optional(),
  exceedsProcessingLimit: z.literal(true).optional(),
});
const settings = z
  .strictObject({
    inputResultId: z.uuid(),
    method,
    profile,
    preservedPath: z.string().min(1),
    preservedSha256: resultMetadataSchema.shape.sha256,
    threshold: byte.optional(),
  })
  .refine(
    (recipe) =>
      recipe.threshold === undefined || recipe.profile === "singleObject"
  );
const result = z.strictObject({
  candidate: resultMetadataSchema,
  settings,
  alpha,
  requiresGridPreparation: z.boolean().optional(),
});
export const backgroundErrors = {
  ACTION_CONFLICT: actionConflict,
  PROJECT_REQUIRED: { message: "Open the project first." },
  ARTIFACT_UNAVAILABLE: {
    message: "The saved Candidate or preserved PNG is unavailable.",
  },
  AMBIGUOUS_BACKGROUND: {
    message:
      "Background separation needs manual review. No Candidate was saved.",
  },
  BACKGROUND_ALREADY_PREPARED: {
    message:
      "Background already prepared. Adjust alpha from the preserved PNG.",
  },
  NO_NATIVE_ALPHA: { message: "The image has no native transparency." },
  UNSUPPORTED_PROFILE: {
    message: "This operation is not suitable for the selected alpha profile.",
  },
  PROCESSING_LIMIT: {
    message: "The image exceeds the local processing budget.",
  },
  WRITE_FAILED: {
    message:
      "Could not save the background result. Check storage and permissions.",
  },
};
export const backgroundErrorSchema = z.enum([
  "ACTION_CONFLICT",
  "PROJECT_REQUIRED",
  "ARTIFACT_UNAVAILABLE",
  "AMBIGUOUS_BACKGROUND",
  "NO_NATIVE_ALPHA",
  "BACKGROUND_ALREADY_PREPARED",
  "UNSUPPORTED_PROFILE",
  "PROCESSING_LIMIT",
  "WRITE_FAILED",
]);
const err = z.strictObject({ Err: backgroundErrorSchema });
export const backgroundInspectionResultSchema = z.union([
  z.strictObject({ Ok: inspection }),
  err,
]);
export const backgroundResultSchema = z.union([
  z.strictObject({ Ok: result }),
  err,
]);
export const backgroundListResultSchema = z.union([
  z.strictObject({ Ok: z.array(result) }),
  err,
]);

const imageMetadata = resultMetadataSchema.pick({
  width: true,
  height: true,
});
const imagePreview = imageMetadata.extend({
  png: z.string().startsWith("data:image/png;base64,"),
});
export const backgroundImagePreviewMetadataResultSchema = z.union([
  z.strictObject({ Ok: imageMetadata }),
  err,
]);
export const backgroundImagePreviewResultSchema = z.union([
  z.strictObject({ Ok: imagePreview }),
  err,
]);
const pieceCount = z.number().int().positive();
const cutoutPreview = imagePreview.extend({
  separatePieces: z
    .strictObject({ count: pieceCount, png: imagePreview.shape.png })
    .optional(),
});
export const backgroundCutoutPreviewMetadataResultSchema = z.union([
  z.strictObject({
    Ok: imageMetadata.extend({ separatePiecesCount: pieceCount.optional() }),
  }),
  err,
]);
export const backgroundCutoutPreviewResultSchema = z.union([
  z.strictObject({ Ok: cutoutPreview }),
  err,
]);
export type BackgroundCutoutPreviewResult = z.infer<
  typeof backgroundCutoutPreviewResultSchema
>;
const alphaThresholdWriteInputSchema = alphaThresholdInputSchema.extend({
  actionId: optionalActionId,
});
export type AlphaThresholdWriteInput = z.infer<
  typeof alphaThresholdWriteInputSchema
>;
export type AlphaThresholdInput = z.infer<typeof alphaThresholdInputSchema>;
export type BackgroundImagePreviewResult = z.infer<
  typeof backgroundImagePreviewResultSchema
>;

const applyBackgroundWriteInputSchema = applyBackgroundInputSchema.extend({
  actionId: optionalActionId,
});
export type ApplyBackgroundWriteInput = z.infer<
  typeof applyBackgroundWriteInputSchema
>;
export type ApplyBackgroundInput = z.infer<typeof applyBackgroundInputSchema>;
export type BackgroundInspection = z.infer<typeof inspection>;
export type BackgroundInspectionResult = z.infer<
  typeof backgroundInspectionResultSchema
>;
export type ApplyBackgroundResult = z.infer<typeof backgroundResultSchema>;
export type BackgroundListResult = z.infer<typeof backgroundListResultSchema>;
export type BackgroundResult = z.infer<typeof result>;

export const backgroundContract = {
  inspectBackground: oc
    .errors(backgroundErrors)
    .input(importedSourceInputSchema)
    .output(inspection),
  applyBackground: oc
    .errors(backgroundErrors)
    .input(applyBackgroundWriteInputSchema)
    .output(result),
  previewBackgroundCutout: oc
    .errors(backgroundErrors)
    .input(applyBackgroundInputSchema)
    .output(cutoutPreview),
  previewAlphaThreshold: oc
    .errors(backgroundErrors)
    .input(alphaThresholdInputSchema)
    .output(imagePreview),
  applyAlphaThreshold: oc
    .errors(backgroundErrors)
    .input(alphaThresholdWriteInputSchema)
    .output(result),
  listBackgroundResults: oc
    .errors(backgroundErrors)
    .input(projectAssetsInputSchema)
    .output(z.array(result)),
  backgroundPreview: oc
    .errors({ ARTIFACT_UNAVAILABLE: backgroundErrors.ARTIFACT_UNAVAILABLE })
    .input(importedSourceInputSchema)
    .output(z.string().startsWith("data:image/png;base64,")),
};
