import { oc } from "@orpc/contract";
import { z } from "zod";

import { resultMetadataSchema } from "../assets/candidate";
import { hdResizeRecipeSchema } from "../editing/hd-resize";
import { integerScaleFactorSchema } from "../editing/integer-scale";
import { approvedRevisionSchema } from "../projects/project";
import { galleryErrors, galleryResultInputSchema } from "./gallery";

export type LibraryRecordInput = z.infer<typeof galleryResultInputSchema>;

const sha256Schema = resultMetadataSchema.shape.sha256;
const settingsSchema = z.record(z.string(), z.json());
const recordSourceSchema = z.strictObject({
  sourceId: z.uuid(),
  imagePath: z.string().min(1),
  sha256: sha256Schema,
});
const recordReferenceSchema = z.strictObject({
  role: z.string(),
  assetId: z.uuid().nullable(),
  revisionId: z.uuid().nullable(),
  sourceId: z.uuid(),
  sourceVersion: z.string(),
  sha256: sha256Schema,
  resultId: z.uuid().nullable(),
});
const recordLocalSchema = z.strictObject({
  selectionId: z.uuid().nullable(),
  selectionSha256: sha256Schema.nullable(),
  operation: z.string(),
  parameters: settingsSchema,
  localSeed: z.string().nullable(),
  algorithmVersion: z.string(),
});
const recordStepSchema = z.strictObject({
  schemaVersion: z.literal(1),
  kind: z.enum(["ai", "import", "local"]),
  result: resultMetadataSchema,
  revision: approvedRevisionSchema.nullable(),
  correctionParent: approvedRevisionSchema.nullable(),
  targetSize: z
    .strictObject({
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    })
    .nullable(),
  local: recordLocalSchema.nullable(),
  /** The imported file's name, on import steps that saved one. */
  fileName: z.string().min(1).optional(),
});
const recordGenerationSchema = z.strictObject({
  resultId: z.uuid(),
  jobId: z.uuid(),
  slotId: z.uuid(),
  attemptId: z.uuid(),
  threadId: z.string().nullable(),
  turnId: z.string().nullable(),
  toolId: z.string().nullable(),
  provider: z.string(),
  binaryVersion: z.string(),
  protocolVersion: z.string(),
  prompt: z.string(),
  requestedSettings: settingsSchema,
  sentSettings: settingsSchema,
  actualSettings: settingsSchema,
  sentReferences: z.array(recordReferenceSchema).nullable(),
  usedReferences: z.array(recordReferenceSchema).nullable(),
  pngStatus: z.literal("verified"),
  turnStatus: z
    .enum([
      "completed",
      "failed",
      "unknown",
      "interrupted",
      "cancelled",
      "timeout",
    ])
    .nullable(),
  errorReason: z.string().nullable(),
  preparation: z
    .enum([
      "pending",
      "locked",
      "processingLimit",
      "cancelled",
      "failed",
      "interrupted",
    ])
    .nullable(),
  paletteLockAlgorithmVersion: z.string().nullable(),
});
const libraryRecordSchema = z.strictObject({
  source: recordSourceSchema,
  origin: recordStepSchema.shape.kind,
  steps: z.tuple([recordStepSchema], recordStepSchema),
  generation: recordGenerationSchema.nullable(),
  editSource: approvedRevisionSchema.optional(),
  hasScaleInput: z.boolean(),
  scaleInput: z
    .strictObject({
      base: resultMetadataSchema,
      savedFactor: integerScaleFactorSchema.optional(),
    })
    .optional(),
  hdDelivery: z
    .strictObject({
      sourceSize: hdResizeRecipeSchema.shape.sourceSize,
      targetSize: hdResizeRecipeSchema.shape.sourceSize,
      resize: hdResizeRecipeSchema.optional(),
    })
    .optional(),
  /** Present while approval would refuse this result as it is. */
  pendingPreparation: z
    .strictObject({
      targetSize: hdResizeRecipeSchema.shape.sourceSize.optional(),
      hd: z.boolean(),
    })
    .optional(),
});
export type LibraryRecord = z.infer<typeof libraryRecordSchema>;

const recordErrors = {
  PROJECT_REQUIRED: galleryErrors.PROJECT_REQUIRED,
  RECORD_INVALID: {
    message: "Could not read the Generation Record. Check the project files.",
  },
};
export const libraryRecordResultSchema = z.union([
  z.strictObject({ Ok: libraryRecordSchema }),
  z.strictObject({ Err: z.enum(["PROJECT_REQUIRED", "RECORD_INVALID"]) }),
]);
export type LibraryRecordResult = z.infer<typeof libraryRecordResultSchema>;
export const libraryRecordContract = oc
  .errors(recordErrors)
  .input(galleryResultInputSchema)
  .output(libraryRecordSchema);
