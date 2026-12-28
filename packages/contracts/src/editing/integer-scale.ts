import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict, optionalActionId } from "../action-id";
import { resultMetadataSchema } from "../assets/candidate";
import { importedSourceInputSchema } from "../assets/import-png";

export const integerScaleFactorSchema = z.number().int().min(2).max(16_384);
const sizeSchema = z.strictObject({
  width: z.number().int().min(1).max(128),
  height: z.number().int().min(1).max(128),
});
export const applyIntegerScaleInputSchema = importedSourceInputSchema.extend({
  actionId: optionalActionId,
  factor: integerScaleFactorSchema,
});
const resultSchema = z
  .strictObject({
    candidate: resultMetadataSchema,
    settings: z.strictObject({
      inputResultId: z.uuid(),
      inputSize: sizeSchema,
      factor: integerScaleFactorSchema,
    }),
  })
  .refine(
    ({ candidate, settings }) =>
      candidate.resultId !== settings.inputResultId &&
      candidate.hasAlpha &&
      candidate.width <= 16_384 &&
      candidate.height <= 16_384 &&
      candidate.width === settings.inputSize.width * settings.factor &&
      candidate.height === settings.inputSize.height * settings.factor
  );
export const integerScaleErrorSchema = z.enum([
  "ACTION_CONFLICT",
  "PROJECT_REQUIRED",
  "ARTIFACT_UNAVAILABLE",
  "PREPARATION_REQUIRED",
  "INVALID_FACTOR",
  "PREVIEW_CHANGED",
  "PROCESSING_LIMIT",
  "WRITE_FAILED",
]);
export const integerScaleErrors = {
  ACTION_CONFLICT: actionConflict,
  PROJECT_REQUIRED: { message: "Open the project first." },
  PREPARATION_REQUIRED: {
    message: "Prepare the pixel grid before scaling this Candidate.",
  },
  ARTIFACT_UNAVAILABLE: {
    message: "The corrected Candidate is unavailable. Check the project files.",
  },
  INVALID_FACTOR: {
    message: "Enter a whole-number scale factor of at least 2.",
  },
  PREVIEW_CHANGED: { message: "The preview changed. Review it again." },
  PROCESSING_LIMIT: {
    message: "The scaled result exceeds the local processing budget.",
  },
  WRITE_FAILED: { message: "Could not save and verify the scaled Candidate." },
};
const errorSchema = z.strictObject({ Err: integerScaleErrorSchema });
export const integerScaleResultSchema = z.union([
  z.strictObject({ Ok: resultSchema }),
  errorSchema,
]);
export const integerScaleListResultSchema = z.union([
  z.strictObject({ Ok: z.array(resultSchema) }),
  errorSchema,
]);
export type ApplyIntegerScaleInput = z.infer<
  typeof applyIntegerScaleInputSchema
>;
export type IntegerScaleResult = z.infer<typeof resultSchema>;
export type ApplyIntegerScaleResult = z.infer<typeof integerScaleResultSchema>;
export type IntegerScaleListResult = z.infer<
  typeof integerScaleListResultSchema
>;

const { sha256 } = resultMetadataSchema.shape;
const removalMetadata = sizeSchema.extend({
  mixedPixels: z.number().int().nonnegative(),
  sha256,
});
const removalPreview = removalMetadata
  .extend({
    png: z.string().startsWith("data:image/png;base64,"),
  })
  .refine(({ width, height, mixedPixels }) => mixedPixels <= width * height);
export const scaleRemovalPreviewMetadataResultSchema = z.union([
  z.strictObject({ Ok: removalMetadata }),
  errorSchema,
]);
export const scaleRemovalPreviewResultSchema = z.union([
  z.strictObject({ Ok: removalPreview }),
  errorSchema,
]);
export const scaleRemovalResultSchema = z.union([
  z.strictObject({ Ok: resultMetadataSchema }),
  errorSchema,
]);
const removeIntegerScaleInput = importedSourceInputSchema.extend({
  actionId: optionalActionId,
  expectedSha256: sha256,
});
export type RemoveIntegerScaleInput = z.infer<typeof removeIntegerScaleInput>;
export type ScaleRemovalPreviewResult = z.infer<
  typeof scaleRemovalPreviewResultSchema
>;
export type ScaleRemovalResult = z.infer<typeof scaleRemovalResultSchema>;

export const integerScaleContract = {
  previewScaleRemoval: oc
    .errors(integerScaleErrors)
    .input(importedSourceInputSchema)
    .output(removalPreview),
  removeIntegerScale: oc
    .errors(integerScaleErrors)
    .input(removeIntegerScaleInput)
    .output(resultMetadataSchema),
  applyIntegerScale: oc
    .errors(integerScaleErrors)
    .input(applyIntegerScaleInputSchema)
    .output(resultSchema),
  listIntegerScaleResults: oc
    .errors(integerScaleErrors)
    .input(importedSourceInputSchema)
    .output(z.array(resultSchema)),
  integerScalePreview: oc
    .errors({ ARTIFACT_UNAVAILABLE: integerScaleErrors.ARTIFACT_UNAVAILABLE })
    .input(importedSourceInputSchema)
    .output(z.string().startsWith("data:image/png;base64,")),
};
