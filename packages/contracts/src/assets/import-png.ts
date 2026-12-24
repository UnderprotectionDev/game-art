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
  "COPY_FAILED",
  "FILE_CHANGED",
  "ARTIFACT_UNAVAILABLE",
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
      "The saved imported candidate is unavailable. Check the project files.",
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

const importMetadataSchema = z.strictObject({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  byteLength: z.number().int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/u),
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
