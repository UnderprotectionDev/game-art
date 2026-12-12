import { oc } from "@orpc/contract";
import { z } from "zod";

import { projectAssetsInputSchema } from "../assets/import-png";
import { approvedRevisionSchema } from "../projects/project";
import {
  exportDimensionsSchema,
  exportInspectionErrors,
  inspectedPngSchema,
} from "./inspect-png";
import type { exportInspectionErrorSchema } from "./inspect-png";

export const writePngInputSchema = projectAssetsInputSchema.extend({
  revisionId: z.uuid(),
});

export const writtenPngInputSchema = writePngInputSchema.extend({
  selectionId: z.uuid(),
});

const writtenPngSchema = z.strictObject({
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
  }),
  path: z.string().min(1),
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
    message: "Choose a PNG file in an existing folder outside the project.",
  },
  DESTINATION_CHANGED: {
    message: "The destination changed. Choose it again to confirm replacement.",
  },
  REVISION_UNAVAILABLE: { message: "The approved Revision is unavailable." },
  WRITE_FAILED: {
    message: "Could not write the PNG. Check the destination and try again.",
  },
  VALIDATION_FAILED: {
    message:
      "The PNG did not match the approved Revision. Choose a destination to retry.",
  },
};
export const pngExportErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "DESTINATION_REQUIRED",
  "INVALID_DESTINATION",
  "DESTINATION_CHANGED",
  "REVISION_UNAVAILABLE",
  "WRITE_FAILED",
  "VALIDATION_FAILED",
]);
export const writePngResultSchema = z.union([
  z.strictObject({ Ok: writtenPngSchema }),
  z.strictObject({ Err: pngExportErrorSchema }),
]);
export type WritePngInput = z.infer<typeof writePngInputSchema>;
export type WrittenPngInput = z.infer<typeof writtenPngInputSchema>;
export type WrittenPng = z.infer<typeof writtenPngSchema>;
export type WritePngResult = z.infer<typeof writePngResultSchema>;
export type ReopenWrittenPngResult =
  | { Ok: z.infer<typeof reopenedPngSchema> }
  | { Err: z.infer<typeof exportInspectionErrorSchema> };

export const writePngContract = {
  writePng: oc
    .errors(pngExportErrors)
    .input(writtenPngInputSchema)
    .output(writtenPngSchema),
  openWrittenPng: oc
    .errors(exportInspectionErrors)
    .input(writtenPngInputSchema)
    .output(reopenedPngSchema),
};
