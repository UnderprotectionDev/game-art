import { oc } from "@orpc/contract";
import { z } from "zod";

import { projectAssetsInputSchema } from "../assets/import-png";
import { approvedRevisionSchema } from "../projects/project";

export const exportDimensionsSchema = z.strictObject({
  width: z.number().int().positive().max(16_384),
  height: z.number().int().positive().max(16_384),
});
const exportInspectionMetadataSchema = exportDimensionsSchema.extend({
  receipt: z
    .strictObject({
      exportId: z.uuid(),
      revision: approvedRevisionSchema,
      sourceSize: exportDimensionsSchema,
      targetSize: exportDimensionsSchema.nullable(),
    })
    .optional(),
});
export const inspectedPngSchema = exportInspectionMetadataSchema.extend({
  preview: z.string().startsWith("data:image/png;base64,"),
});
export type InspectedPng = z.infer<typeof inspectedPngSchema>;

export const exportInspectionErrors = {
  PROJECT_REQUIRED: { message: "Open the project before inspecting a PNG." },
  FILE_REQUIRED: { message: "Choose a PNG first." },
  FILE_UNREADABLE: {
    message:
      "Could not read the selected PNG. Check its location, permissions and size.",
  },
  INVALID_PNG: {
    message: "The selected file is not a supported PNG. Choose a valid PNG.",
  },
};
export const exportInspectionErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "FILE_REQUIRED",
  "FILE_UNREADABLE",
  "INVALID_PNG",
]);
export const exportDimensionsResultSchema = z.union([
  z.strictObject({ Ok: exportInspectionMetadataSchema }),
  z.strictObject({ Err: exportInspectionErrorSchema }),
]);
export type InspectPngResult =
  | { Ok: InspectedPng }
  | { Err: z.infer<typeof exportInspectionErrorSchema> };

export const exportsContract = {
  inspectPng: oc
    .errors(exportInspectionErrors)
    .input(projectAssetsInputSchema)
    .output(inspectedPngSchema),
};
