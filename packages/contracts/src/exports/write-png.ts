import { oc } from "@orpc/contract";
import { z } from "zod";

import { projectAssetsInputSchema } from "../assets/import-png";
import { hdResizeRecipeSchema } from "../editing/hd-resize";
import { approvedRevisionSchema } from "../projects/project";
import { paletteSchema } from "../styles/palette";
import {
  exportDimensionsSchema,
  exportInspectionErrors,
  inspectedPngSchema,
} from "./inspect-png";
import type { exportInspectionErrorSchema } from "./inspect-png";

export const writePngInputSchema = projectAssetsInputSchema.extend({
  revisionId: z.uuid(),
});

export const writePngRequestSchema = writePngInputSchema.extend({
  selectionId: z.uuid(),
});

export const exportRetryDestinationSchema = z.strictObject({
  file: z.string().min(1),
  confirmedVersion: z.string().nullable(),
});

export const exportReceiptInputSchema = projectAssetsInputSchema.extend({
  exportId: z.uuid(),
});

export const listExportsInputSchema = projectAssetsInputSchema.extend({
  assetId: z.uuid(),
});

export const exportDestinationInputSchema = writePngInputSchema.extend({
  previousExportId: z.uuid().optional(),
  /** File name the Save dialog proposes, derived from the Asset name. */
  suggestedName: z
    .string()
    .max(128)
    .regex(/^[^/\\]+\.png$/u)
    .optional(),
  /** Revision label shown in the replace confirmation, such as R2. */
  revisionLabel: z
    .string()
    .regex(/^R(?:\d{1,6}|-[0-9a-f]{8})$/u)
    .optional(),
  /** Selection whose path the retry writes again after failed validation. */
  retrySelectionId: z.uuid().optional(),
});

export const exportDestinationSchema = z.strictObject({
  selectionId: z.uuid(),
  path: z.string().min(1),
  replacesExisting: z.boolean(),
});

export const writtenPngSchema = z.strictObject({
  exportId: z.uuid(),
  exportedAt: z.iso.datetime(),
  revision: approvedRevisionSchema,
  sourceSize: exportDimensionsSchema,
  targetSize: exportDimensionsSchema.nullable(),
  actualSize: exportDimensionsSchema,
  validation: z.strictObject({
    alpha: z.strictObject({
      hasTransparentPixels: z.boolean(),
      hasPartialAlpha: z.boolean(),
    }),
    blockFactor: z.number().int().min(2).max(16_384).nullable(),
    paletteId: z.uuid().nullable(),
    hdResize: hdResizeRecipeSchema.optional(),
  }),
  path: z.string().min(1),
  /** The path Godot knows the file by, when this was a Godot delivery. */
  resPath: z.string().startsWith("res://").optional(),
});

const exportHistoryEntrySchema = z.strictObject({
  receipt: writtenPngSchema,
  replacedByExportId: z.uuid().nullable(),
  orderUnknown: z.boolean(),
});

const exportHistoryIssueSchema = z.strictObject({
  reason: z.enum([
    "RECEIPT_UNREADABLE",
    "PENDING_UNREADABLE",
    "DESTINATION_UNCONFIRMED",
  ]),
  file: z.string().min(1),
});

const exportHistorySchema = z.strictObject({
  entries: z.array(exportHistoryEntrySchema),
  issues: z.array(exportHistoryIssueSchema),
});

const reopenedPngSchema = inspectedPngSchema.extend({
  matchesWrittenPng: z.boolean(),
});

export const pngExportErrors = {
  PROJECT_REQUIRED: { message: "Open the project before exporting a PNG." },
  DESTINATION_REQUIRED: {
    message: "Choose a save location for this Revision.",
  },
  INVALID_DESTINATION: {
    message: "Choose a different file for the PNG.",
  },
  INVALID_DESTINATION_EXTENSION: {
    message: "Choose a filename ending in .png.",
  },
  DESTINATION_FOLDER_MISSING: {
    message: "The destination folder no longer exists.",
  },
  DESTINATION_INSIDE_PROJECT: {
    message: "Choose a save location outside the project folder.",
  },
  DESTINATION_PERMISSION_DENIED: {
    message: "The PNG could not be written because permission was denied.",
  },
  DESTINATION_CHANGED: {
    message: "The destination changed. Choose it again to confirm replacement.",
  },
  INVALID_REVISION_PNG: {
    message:
      "The approved Revision contains an invalid PNG and cannot be exported.",
  },
  REVISION_UNAVAILABLE: { message: "The approved Revision is unavailable." },
  WRITE_FAILED: {
    message: "Could not write the PNG. Check the destination and try again.",
  },
  UNSUPPORTED_DESTINATION: {
    message:
      "This volume cannot safely publish a new PNG. Choose a different save location.",
  },
  RECEIPT_UNAVAILABLE: {
    message:
      "The receipt could not be saved in the project's png-exports folder, so the PNG was not written.",
  },
  RECEIPT_PERMISSION_DENIED: {
    message:
      "No write access to the project's png-exports folder, so the PNG was not written.",
  },
  RECEIPT_UNCERTAIN: {
    message:
      "The PNG may have been written. Check the destination and export receipts before trying again.",
  },
  VALIDATION_FAILED: {
    message:
      "The PNG did not match the approved Revision. Retry or choose another destination.",
  },
} satisfies Record<z.infer<typeof pngExportErrorSchema>, { message: string }>;
export const pngExportErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "DESTINATION_REQUIRED",
  "INVALID_DESTINATION",
  "INVALID_DESTINATION_EXTENSION",
  "DESTINATION_FOLDER_MISSING",
  "DESTINATION_INSIDE_PROJECT",
  "DESTINATION_PERMISSION_DENIED",
  "DESTINATION_CHANGED",
  "INVALID_REVISION_PNG",
  "REVISION_UNAVAILABLE",
  "WRITE_FAILED",
  "UNSUPPORTED_DESTINATION",
  "VALIDATION_FAILED",
  "RECEIPT_UNAVAILABLE",
  "RECEIPT_PERMISSION_DENIED",
  "RECEIPT_UNCERTAIN",
]);
const exportSaveFolderSchema = z.strictObject({
  projectFolder: z.string().min(1),
  saveFolder: z.string().min(1),
});
export const exportDestinationCheckSchema = z.union([
  z.strictObject({ Ok: z.null() }),
  z.strictObject({ Err: pngExportErrorSchema }),
]);
export const writePngResultSchema = z.union([
  z.strictObject({ Ok: writtenPngSchema }),
  z.strictObject({ Err: pngExportErrorSchema }),
]);
const preparedPngSchema = z.strictObject({
  sourceSize: exportDimensionsSchema,
  targetSize: exportDimensionsSchema.nullable(),
  actualSize: exportDimensionsSchema,
  hd: z.boolean(),
  hdResize: hdResizeRecipeSchema.optional(),
  palette: paletteSchema.nullable(),
  blockFactor: writtenPngSchema.shape.validation.shape.blockFactor,
});
export const preparePngResultSchema = z.union([
  z.strictObject({ Ok: preparedPngSchema }),
  z.strictObject({ Err: pngExportErrorSchema }),
]);
export const exportHistoryErrors = {
  PROJECT_REQUIRED: {
    message: "Open the project before viewing export receipts.",
  },
  HISTORY_UNAVAILABLE: {
    message: "Could not read this Project's PNG export receipts.",
  },
};
const exportHistoryErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "HISTORY_UNAVAILABLE",
]);
export const exportSaveFolderResultSchema = z.union([
  z.strictObject({ Ok: exportSaveFolderSchema.nullable() }),
  z.strictObject({ Err: exportHistoryErrorSchema }),
]);
export const exportDialogRequestSchema = z.discriminatedUnion("type", [
  projectAssetsInputSchema.extend({
    type: z.literal("export:save-folder"),
    fallbackFolders: z.array(z.string().min(1)).max(2),
  }),
  projectAssetsInputSchema.extend({
    type: z.literal("export:check-destination"),
    file: z.string().min(1),
  }),
]);
export const exportHistoryResultSchema = z.union([
  z.strictObject({ Ok: exportHistorySchema }),
  z.strictObject({ Err: exportHistoryErrorSchema }),
]);
export const exportReceiptDestinationSchema = z.strictObject({
  path: z.string().min(1),
  verifiedVersion: z.string().min(1).nullable(),
});
export const exportReceiptResultSchema = z.union([
  z.strictObject({ Ok: exportReceiptDestinationSchema.nullable() }),
  z.strictObject({ Err: exportHistoryErrorSchema }),
]);

export type ExportDestinationInput = z.infer<
  typeof exportDestinationInputSchema
>;
export type ExportDestination = z.infer<typeof exportDestinationSchema>;
export type ExportSaveFolder = z.infer<typeof exportSaveFolderSchema>;
export type ExportDestinationCheck = z.infer<
  typeof exportDestinationCheckSchema
>;
export type PngExportError = z.infer<typeof pngExportErrorSchema>;
export type ExportReceiptDestination = z.infer<
  typeof exportReceiptDestinationSchema
>;
export type PreparedPng = z.infer<typeof preparedPngSchema>;
export type PreparePngResult = z.infer<typeof preparePngResultSchema>;
export type ExportReceiptInput = z.infer<typeof exportReceiptInputSchema>;
export type ListExportsInput = z.infer<typeof listExportsInputSchema>;
export type ExportHistoryResult = z.infer<typeof exportHistoryResultSchema>;
export type ExportHistoryEntry = z.infer<typeof exportHistoryEntrySchema>;
export type ExportHistoryIssue = z.infer<typeof exportHistoryIssueSchema>;
export type WritePngInput = z.infer<typeof writePngInputSchema>;
export type WritePngRequest = z.infer<typeof writePngRequestSchema>;
export type WrittenPng = z.infer<typeof writtenPngSchema>;
export type WritePngResult = z.infer<typeof writePngResultSchema>;
export type ReopenWrittenPngResult =
  | { Ok: z.infer<typeof reopenedPngSchema> }
  | { Err: z.infer<typeof exportInspectionErrorSchema> };

export const writePngContract = {
  preparePng: oc
    .errors(pngExportErrors)
    .input(writePngInputSchema)
    .output(preparedPngSchema),
  writePng: oc
    .errors(pngExportErrors)
    .input(writePngRequestSchema)
    .output(writtenPngSchema),
  list: oc
    .errors(exportHistoryErrors)
    .input(listExportsInputSchema)
    .output(exportHistorySchema),
  openWrittenPng: oc
    .errors(exportInspectionErrors)
    .input(exportReceiptInputSchema)
    .output(reopenedPngSchema),
};
