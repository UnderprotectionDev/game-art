import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict, optionalActionId } from "../action-id";
import { resultMetadataSchema } from "../assets/candidate";
import { importedSourceInputSchema } from "../assets/import-png";

const factorSchema = z.number().int().min(2).max(16_384);
const sizeSchema = z.strictObject({
  width: z.number().int().min(1).max(128),
  height: z.number().int().min(1).max(128),
});
export const applyIntegerScaleInputSchema = importedSourceInputSchema.extend({
  actionId: optionalActionId,
  factor: factorSchema,
});
const resultSchema = z
  .strictObject({
    candidate: resultMetadataSchema,
    settings: z.strictObject({
      inputResultId: z.uuid(),
      inputSize: sizeSchema,
      factor: factorSchema,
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
  "INVALID_FACTOR",
  "PROCESSING_LIMIT",
  "WRITE_FAILED",
]);
export const integerScaleErrors = {
  ACTION_CONFLICT: actionConflict,
  PROJECT_REQUIRED: { message: "Open the project first." },
  ARTIFACT_UNAVAILABLE: {
    message: "The corrected Candidate is unavailable. Check the project files.",
  },
  INVALID_FACTOR: {
    message: "Enter a whole-number scale factor of at least 2.",
  },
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

export const integerScaleContract = {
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
