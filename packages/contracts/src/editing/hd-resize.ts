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

type Size = z.infer<typeof dimensionsSchema>;

function rounded(scaled: number, divisor: number) {
  return Math.max(1, Math.floor((scaled + Math.floor(divisor / 2)) / divisor));
}

/** The sampled artwork before transparent padding or center crop. */
function fittedSize(input: Size, target: Size, fit: HdFit): Size {
  const byWidth = target.width * input.height;
  const byHeight = target.height * input.width;
  const fitWidth =
    fit === "contain" ? byWidth <= byHeight : byWidth >= byHeight;
  return fitWidth
    ? { width: target.width, height: rounded(byWidth, input.width) }
    : { width: rounded(byHeight, input.height), height: target.height };
}

/** Whether HD delivery can process this combination. Mirrors
 * `fits_processing_budget` in the Rust core, which stays the authority; both
 * read the same cases from `tests/fixtures/hd-resize.json`. */
export function hdResizeFits(input: Size, target: Size, fit: HdFit) {
  const fitted = fittedSize(input, target, fit);
  const unscaled =
    fitted.width === input.width && fitted.height === input.height;
  const croppedUpscale =
    fit === "cover" &&
    (fitted.width !== target.width || fitted.height !== target.height) &&
    fitted.width >= input.width &&
    fitted.height >= input.height;
  return (
    unscaled ||
    croppedUpscale ||
    (input.width + fitted.width) * fitted.height <= 2 * 4096 * 4096
  );
}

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
      "This Target Size and fit exceed the local processing budget for the current image. Choose a smaller Target Size.",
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
