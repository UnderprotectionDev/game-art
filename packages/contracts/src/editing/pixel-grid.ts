import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict, optionalActionId } from "../action-id";
import { resultMetadataSchema } from "../assets/candidate";
import {
  importedSourceInputSchema,
  projectAssetsInputSchema,
} from "../assets/import-png";
import { approvedRevisionSchema } from "../projects/project";
import { paletteSchema } from "../styles/palette";

export const maxPixelGridTargetEdge = 128;
export const targetSizeSchema = z.strictObject({
  width: z.number().int().min(1).max(maxPixelGridTargetEdge),
  height: z.number().int().min(1).max(maxPixelGridTargetEdge),
});
export const pixelGridSchema = z
  .strictObject({
    pitchX: z.number().multipleOf(0.25).min(1).max(16_384),
    pitchY: z.number().multipleOf(0.25).min(1).max(16_384),
    phaseX: z.number().multipleOf(0.25).nonnegative(),
    phaseY: z.number().multipleOf(0.25).nonnegative(),
  })
  .refine((grid) => grid.phaseX < grid.pitchX && grid.phaseY < grid.pitchY);
const fitSchema = z.enum(["pad", "crop"]);
const thresholdSchema = z.number().int().min(0).max(255).nullable();
/** Only used without a reliable or manual grid. Absent chooses automatically;
 * "all" keeps mixed colors. */
const gridColorsSchema = z.union([
  z.literal([16, 24, 32, 48]),
  z.literal("all"),
]);
export type GridColors = z.infer<typeof gridColorsSchema>;
export const applyPixelGridInputSchema = importedSourceInputSchema.extend({
  targetSize: targetSizeSchema,
  sampling: z.enum(["area", "auto"]).optional(),
  manualGrid: pixelGridSchema.nullable(),
  fit: fitSchema,
  paletteId: z.uuid().nullable(),
  alphaThreshold: thresholdSchema,
  guideRevisionId: z.uuid().optional(),
  colors: gridColorsSchema.optional(),
  /** Fill the target with the visible content, leaving a 1 px margin. */
  trim: z.boolean().optional(),
});
export const savePixelGridInputSchema = z.strictObject({
  actionId: optionalActionId,
  grid: applyPixelGridInputSchema,
  expectedPalette: paletteSchema.nullable(),
});
const sourceSchema = resultMetadataSchema.omit({
  resultId: true,
  recordPath: true,
});
const recipeSchema = z.strictObject({
  inputResultId: z.uuid(),
  targetSize: targetSizeSchema,
  manualGrid: pixelGridSchema.nullable(),
  detectedGrid: pixelGridSchema.nullable(),
  fit: fitSchema,
  silhouetteCropped: z.boolean(),
  palette: paletteSchema.nullable(),
  alphaThreshold: thresholdSchema,
  guide: z
    .strictObject({
      revision: approvedRevisionSchema,
      logicalSize: targetSizeSchema,
    })
    .optional(),
  colors: gridColorsSchema.optional(),
  trim: z.boolean().optional(),
});
const samplingReportSchema = z.strictObject({
  /** "grid" ignores colors and trim; "area" may hold mixed colors. */
  method: z.enum(["grid", "area", "palette"]),
  trim: z.enum(["off", "applied", "notNeeded", "empty", "gridUnsupported"]),
});
const inspectionSchema = z.strictObject({
  source: sourceSchema,
  preparationInput: resultMetadataSchema.optional(),
  detectedGrid: pixelGridSchema.nullable(),
  inheritedPalette: paletteSchema.nullable(),
  startingSettings: recipeSchema.optional(),
});
const resultSchema = z
  .strictObject({
    candidate: resultMetadataSchema,
    settings: recipeSchema,
  })
  .refine(
    ({ candidate, settings }) =>
      candidate.width === settings.targetSize.width &&
      candidate.height === settings.targetSize.height &&
      (!settings.silhouetteCropped || settings.fit === "crop")
  );

export const gridPreviewMetadataSchema = z.strictObject({
  inputCandidate: resultMetadataSchema,
  source: sourceSchema,
  preparationInput: resultMetadataSchema.optional(),
  settings: recipeSchema,
  targetSha256: resultMetadataSchema.shape.sha256,
  hasTransparency: z.boolean(),
  gridDetectionSkipped: z.boolean(),
  /** Absent for an approved image that is shown unchanged. */
  sampling: samplingReportSchema.optional(),
});
const pngDataUrlSchema = z.string().startsWith("data:image/png;base64,");
const previewIdentityMatches = ({
  inputCandidate,
  source,
  preparationInput,
  settings,
  gridDetectionSkipped,
}: z.infer<typeof gridPreviewMetadataSchema>) =>
  inputCandidate.resultId === settings.inputResultId &&
  inputCandidate.sourceId === source.sourceId &&
  (preparationInput === undefined ||
    preparationInput.sourceId === source.sourceId) &&
  (!gridDetectionSkipped ||
    (settings.detectedGrid === null && settings.manualGrid === null)) &&
  (!settings.silhouetteCropped || settings.fit === "crop");

const gridPreviewSchema = gridPreviewMetadataSchema
  .extend({
    inputPng: pngDataUrlSchema,
    targetPng: pngDataUrlSchema,
  })
  .refine(previewIdentityMatches);

export const pixelGridErrorSchema = z.enum([
  "ACTION_CONFLICT",
  "PROJECT_REQUIRED",
  "ARTIFACT_UNAVAILABLE",
  "INVALID_GRID",
  "PROCESSING_LIMIT",
  "STALE_PREVIEW",
  "PALETTE_UNAVAILABLE",
  "GUIDE_UNAVAILABLE",
  "HD_UNSUPPORTED",
  "BACKGROUND_THRESHOLD_UNSUPPORTED",
  "WRITE_FAILED",
]);
export const pixelGridErrors = {
  ACTION_CONFLICT: actionConflict,
  GUIDE_UNAVAILABLE: {
    message:
      "Choose an approved pixel-art Revision with a supported logical size.",
  },
  PROJECT_REQUIRED: { message: "Open the project first." },
  ARTIFACT_UNAVAILABLE: {
    message:
      "The saved Source or result is unavailable. Check the project files.",
  },
  INVALID_GRID: {
    message: "Enter valid target dimensions, grid pitch and phase.",
  },
  PROCESSING_LIMIT: {
    message: "The Source exceeds the local processing budget.",
  },
  STALE_PREVIEW: {
    message:
      "The palette changed after this preview. Review the new preview, then apply again.",
  },
  PALETTE_UNAVAILABLE: {
    message: "The saved palette is unavailable. Choose another palette.",
  },
  HD_UNSUPPORTED: {
    message: "HD artwork is not grid-corrected or scaled automatically.",
  },
  BACKGROUND_THRESHOLD_UNSUPPORTED: {
    message:
      "Adjust alpha from the preserved background PNG, not in grid correction.",
  },
  WRITE_FAILED: {
    message:
      "Could not save the grid correction. Check storage and permissions.",
  },
};
const errorSchema = z.strictObject({ Err: pixelGridErrorSchema });
export const gridPreviewMetadataResultSchema = z.union([
  z.strictObject({
    Ok: gridPreviewMetadataSchema.refine(previewIdentityMatches),
  }),
  errorSchema,
]);
export const gridPreviewResultSchema = z.union([
  z.strictObject({ Ok: gridPreviewSchema }),
  errorSchema,
]);
export type GridPreviewResult = z.infer<typeof gridPreviewResultSchema>;
export type GridPreview = z.infer<typeof gridPreviewSchema>;
export const pixelGridInspectionResultSchema = z.union([
  z.strictObject({ Ok: inspectionSchema }),
  errorSchema,
]);
export const pixelGridResultSchema = z.union([
  z.strictObject({ Ok: resultSchema }),
  errorSchema,
]);
export const pixelGridListResultSchema = z.union([
  z.strictObject({ Ok: z.array(resultSchema) }),
  errorSchema,
]);
export type SavePixelGridInput = z.infer<typeof savePixelGridInputSchema>;
export type ApplyPixelGridInput = z.infer<typeof applyPixelGridInputSchema>;
export type PixelGridInspection = z.infer<typeof inspectionSchema>;
export type PixelGridResult = z.infer<typeof resultSchema>;
export type PixelGridInspectionResult = z.infer<
  typeof pixelGridInspectionResultSchema
>;
export type ApplyPixelGridResult = z.infer<typeof pixelGridResultSchema>;
export type PixelGridListResult = z.infer<typeof pixelGridListResultSchema>;
export type PixelGrid = z.infer<typeof pixelGridSchema>;

const preview = oc
  .errors({ ARTIFACT_UNAVAILABLE: pixelGridErrors.ARTIFACT_UNAVAILABLE })
  .input(importedSourceInputSchema)
  .output(z.string().startsWith("data:image/png;base64,"));
export const pixelGridContract = {
  inspectPixelGrid: oc
    .errors(pixelGridErrors)
    .input(importedSourceInputSchema)
    .output(inspectionSchema),
  gridInputPreview: preview,
  previewGridTarget: oc
    .errors(pixelGridErrors)
    .input(applyPixelGridInputSchema)
    .output(
      gridPreviewMetadataSchema
        .extend({ targetPng: pngDataUrlSchema })
        .refine(previewIdentityMatches)
    ),
  previewPixelGrid: oc
    .errors(pixelGridErrors)
    .input(applyPixelGridInputSchema)
    .output(gridPreviewSchema),
  applyPixelGrid: oc
    .errors(pixelGridErrors)
    .input(savePixelGridInputSchema)
    .output(resultSchema),
  listPixelGridResults: oc
    .errors(pixelGridErrors)
    .input(projectAssetsInputSchema)
    .output(z.array(resultSchema)),
  pixelGridPreview: preview,
};
