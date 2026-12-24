import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict, optionalActionId } from "../action-id";
import { resultMetadataSchema } from "../assets/candidate";
import { importedSourceInputSchema } from "../assets/import-png";

const dimensionSchema = z.number().int().min(1).max(16_384);
const dimensionsSchema = z.strictObject({
  width: dimensionSchema,
  height: dimensionSchema,
});
export const hdTargetSizeSchema = dimensionsSchema.refine(
  ({ width, height }) => width * height <= 16 * 1024 * 1024,
  "Target Size exceeds the local PNG limit."
);
export const hdFitSchema = z.enum(["contain", "cover"]);
export const applyHdResizeInputSchema = importedSourceInputSchema.extend({
  actionId: optionalActionId,
  targetSize: hdTargetSizeSchema.nullable(),
  fit: hdFitSchema,
});
export const hdResizeRecipeSchema = z.strictObject({
  inputResultId: z.uuid(),
  sourceSize: dimensionsSchema,
  inputSize: dimensionsSchema,
  targetSize: hdTargetSizeSchema,
  fittedSize: z.strictObject({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  fit: hdFitSchema,
});
const savedResultSchema = z
  .strictObject({
    candidate: resultMetadataSchema,
    settings: hdResizeRecipeSchema,
  })
  .refine(
    ({ candidate, settings }) =>
      candidate.resultId !== settings.inputResultId &&
      candidate.width === settings.targetSize.width &&
      candidate.height === settings.targetSize.height
  );
export const hdResizeErrorSchema = z.enum([
  "ACTION_CONFLICT",
  "PROJECT_REQUIRED",
  "ARTIFACT_UNAVAILABLE",
  "INVALID_TARGET",
  "PROCESSING_LIMIT",
  "WRITE_FAILED",
]);
export const hdResizeErrors = {
  ACTION_CONFLICT: actionConflict,
  PROJECT_REQUIRED: {
    message: "Open the project before preparing HD delivery.",
  },
  ARTIFACT_UNAVAILABLE: { message: "The saved HD Candidate is unavailable." },
  INVALID_TARGET: {
    message: "Enter a Target Size within the local PNG limit.",
  },
  PROCESSING_LIMIT: {
    message:
      "This fit exceeds the local processing budget. Try a smaller target or use Contain.",
  },
  WRITE_FAILED: { message: "Could not save and verify the HD Candidate." },
};
export const hdResizeResultSchema = z.union([
  z.strictObject({ Ok: savedResultSchema }),
  z.strictObject({ Err: hdResizeErrorSchema }),
]);

export type HdFit = z.infer<typeof hdFitSchema>;
export type ApplyHdResizeInput = z.infer<typeof applyHdResizeInputSchema>;
export type ApplyHdResizeResult = z.infer<typeof hdResizeResultSchema>;
export type HdResizeRecipe = z.infer<typeof hdResizeRecipeSchema>;

export const hdResizeContract = {
  applyHdResize: oc
    .errors(hdResizeErrors)
    .input(applyHdResizeInputSchema)
    .output(savedResultSchema),
  hdResizePreview: oc
    .errors({ ARTIFACT_UNAVAILABLE: hdResizeErrors.ARTIFACT_UNAVAILABLE })
    .input(importedSourceInputSchema)
    .output(z.string().startsWith("data:image/png;base64,")),
};
