import { oc } from "@orpc/contract";
import { z } from "zod";

import { candidateSchema } from "./candidate";

export const importPngInputSchema = z.strictObject({ projectId: z.uuid() });
export const importedSourceInputSchema = importPngInputSchema.extend({
  resultId: z.uuid(),
});
export type ImportPngInput = z.infer<typeof importPngInputSchema>;
export type ImportedSourceInput = z.infer<typeof importedSourceInputSchema>;
export type Candidate = z.infer<typeof candidateSchema>;

export const importErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "FILE_REQUIRED",
  "FILE_UNREADABLE",
  "INVALID_PNG",
  "COPY_FAILED",
  "ARTIFACT_UNAVAILABLE",
]);
export const importErrors = {
  PROJECT_REQUIRED: { message: "Open the project before importing a PNG." },
  FILE_REQUIRED: { message: "Choose a PNG first." },
  FILE_UNREADABLE: {
    message:
      "Could not read the selected PNG. Check its location and permissions.",
  },
  INVALID_PNG: {
    message: "The selected file is not a supported PNG. Choose a valid PNG.",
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
  z.strictObject({ Ok: candidateSchema }),
  z.strictObject({ Err: importErrorSchema }),
]);
export const importedCandidatesResultSchema = z.union([
  z.strictObject({ Ok: z.array(candidateSchema) }),
  z.strictObject({ Err: importErrorSchema }),
]);
export type ImportResult = z.infer<typeof importResultSchema>;
export type ImportedCandidatesResult = z.infer<
  typeof importedCandidatesResultSchema
>;

export const assetsContract = {
  importPng: oc
    .errors(importErrors)
    .input(importPngInputSchema)
    .output(candidateSchema),
  listImports: oc
    .errors(importErrors)
    .input(importPngInputSchema)
    .output(z.array(candidateSchema)),
  importedSourcePreview: oc
    .errors({ ARTIFACT_UNAVAILABLE: importErrors.ARTIFACT_UNAVAILABLE })
    .input(importedSourceInputSchema)
    .output(z.string().startsWith("data:image/png;base64,")),
};
