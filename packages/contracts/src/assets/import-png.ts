import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict, optionalActionId } from "../action-id";
import { artTypeSchema } from "../jobs/art-type";
import { resultMetadataSchema } from "./candidate";

export const projectAssetsInputSchema = z.strictObject({ projectId: z.uuid() });
export const importedSourceInputSchema = projectAssetsInputSchema.extend({
  resultId: z.uuid(),
});
export type ProjectAssetsInput = z.infer<typeof projectAssetsInputSchema>;
export type ImportedSourceInput = z.infer<typeof importedSourceInputSchema>;

export const importErrorSchema = z.enum([
  "ACTION_CONFLICT",
  "PROJECT_REQUIRED",
  "FILE_REQUIRED",
  "FILE_UNREADABLE",
  "INVALID_PNG",
  "PNG_TOO_LARGE",
  "PIXEL_ART_SOURCE_TOO_LARGE",
  "PNG_NO_VISIBLE_PIXELS",
  "COPY_FAILED",
  "FILE_CHANGED",
  "ARTIFACT_UNAVAILABLE",
  "INVALID_TARGET",
]);
export const importErrors = {
  ACTION_CONFLICT: actionConflict,
  PROJECT_REQUIRED: { message: "Open the project before importing a PNG." },
  FILE_REQUIRED: { message: "Choose a PNG first." },
  FILE_UNREADABLE: {
    message:
      "Could not read the selected PNG. Check its location and permissions.",
  },
  INVALID_PNG: {
    message: "The selected file is not a supported PNG. Choose a valid PNG.",
  },
  PNG_TOO_LARGE: {
    message:
      "This PNG is too large to open. GameArtCraft can unpack up to 128 MiB of image data, with up to 16,384 pixels per side. Use a smaller copy.",
  },
  PIXEL_ART_SOURCE_TOO_LARGE: {
    message:
      "This PNG is too large for Pixel art. Choose HD or use a smaller PNG.",
  },
  PNG_NO_VISIBLE_PIXELS: {
    message: "This PNG has no visible pixels.",
  },
  FILE_CHANGED: {
    message:
      "The selected PNG changed after preview. Choose it again to review the new file.",
  },
  COPY_FAILED: {
    message:
      "Could not copy the PNG into the project. Check storage and permissions.",
  },
  ARTIFACT_UNAVAILABLE: {
    message:
      "The saved PNG for this import is missing or damaged. Check the project files.",
  },
  INVALID_TARGET: {
    message: "Choose a sprite size from 1 to 128 pixels on each side.",
  },
};
export const importResultSchema = z.union([
  z.strictObject({ Ok: resultMetadataSchema }),
  z.strictObject({ Err: importErrorSchema }),
]);
export const importedCandidatesResultSchema = z.union([
  z.strictObject({ Ok: z.array(resultMetadataSchema) }),
  z.strictObject({ Err: importErrorSchema }),
]);
export type ImportResult = z.infer<typeof importResultSchema>;
export type ImportedCandidatesResult = z.infer<
  typeof importedCandidatesResultSchema
>;

/** Same limits as a pixel grid, which makes the sprite at this size. */
const spriteEdgeSchema = z.number().int().min(1).max(128);
const spriteSizeSchema = z.strictObject({
  width: spriteEdgeSchema,
  height: spriteEdgeSchema,
});
const importMetadataSchema = z.strictObject({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  byteLength: z.number().int().positive(),
  pixelArtEligible: z.boolean(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/u),
  /** Whole cells in a reliably detected pixel grid. */
  spriteSize: spriteSizeSchema.optional(),
  /** The newest import of these exact bytes, if the Project has one. */
  existing: z
    .strictObject({
      result: resultMetadataSchema,
      fileName: z.string().min(1).optional(),
    })
    .optional(),
});
export const importInspectionSchema = importMetadataSchema.extend({
  file: z.string().min(1),
  selectionId: z.uuid(),
  preview: z.string().startsWith("data:image/png;base64,"),
});
const importInspectionResultSchema = z.union([
  z.strictObject({ Ok: importInspectionSchema }),
  z.strictObject({ Err: importErrorSchema }),
]);
export const importMetadataResultSchema = z.union([
  z.strictObject({ Ok: importMetadataSchema }),
  z.strictObject({ Err: importErrorSchema }),
]);
export const confirmImportInputSchema = projectAssetsInputSchema.extend({
  actionId: optionalActionId,
  selectionId: z.uuid(),
  artType: artTypeSchema.optional(),
  /** A Pixel art sprite size other than the source's own size. */
  targetSize: spriteSizeSchema.optional(),
});
export type ConfirmImportInput = z.infer<typeof confirmImportInputSchema>;
export type ImportInspection = z.infer<typeof importInspectionSchema>;
export type ImportInspectionResult = z.infer<
  typeof importInspectionResultSchema
>;

export const assetsContract = {
  inspectImport: oc
    .errors(importErrors)
    .input(projectAssetsInputSchema)
    .output(importInspectionSchema),
  discardImport: oc.input(projectAssetsInputSchema).output(z.null()),
  importPng: oc
    .errors(importErrors)
    .input(confirmImportInputSchema)
    .output(resultMetadataSchema),
  listImports: oc
    .errors(importErrors)
    .input(projectAssetsInputSchema)
    .output(z.array(resultMetadataSchema)),
  importedSourcePreview: oc
    .errors({ ARTIFACT_UNAVAILABLE: importErrors.ARTIFACT_UNAVAILABLE })
    .input(importedSourceInputSchema)
    .output(z.string().startsWith("data:image/png;base64,")),
};
