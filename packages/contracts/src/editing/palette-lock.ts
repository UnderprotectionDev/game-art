import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict, optionalActionId } from "../action-id";
import { resultMetadataSchema } from "../assets/candidate";
import {
  importedSourceInputSchema,
  projectAssetsInputSchema,
} from "../assets/import-png";
import { paletteSchema } from "../styles/palette";

export const applyPaletteLockInputSchema = importedSourceInputSchema.extend({
  actionId: optionalActionId,
  paletteId: z.uuid().nullable(),
});
const resultSchema = z.strictObject({
  candidate: resultMetadataSchema,
  inputResultId: z.uuid(),
  palette: paletteSchema.nullable(),
});
export const paletteLockErrorSchema = z.enum([
  "ACTION_CONFLICT",
  "PROJECT_REQUIRED",
  "PALETTE_UNAVAILABLE",
  "ARTIFACT_UNAVAILABLE",
  "WRITE_FAILED",
  "PROCESSING_LIMIT",
]);
export const paletteLockErrors = {
  ACTION_CONFLICT: actionConflict,
  PROJECT_REQUIRED: { message: "Open the project first." },
  PALETTE_UNAVAILABLE: {
    message:
      "The saved palette is unavailable. Choose a saved palette and retry.",
  },
  ARTIFACT_UNAVAILABLE: {
    message: "The saved candidate is unavailable. Check the project files.",
  },
  PROCESSING_LIMIT: {
    message:
      "This image and palette exceed the local processing budget. Choose a smaller palette or image.",
  },
  WRITE_FAILED: {
    message:
      "Could not save the palette lock result. Check storage and permissions.",
  },
};
export const paletteLockResultSchema = z.union([
  z.strictObject({ Ok: resultSchema }),
  z.strictObject({ Err: paletteLockErrorSchema }),
]);
export const paletteLockListResultSchema = z.union([
  z.strictObject({ Ok: z.array(resultSchema) }),
  z.strictObject({ Err: paletteLockErrorSchema }),
]);
export type ApplyPaletteLockInput = z.infer<typeof applyPaletteLockInputSchema>;
export type PaletteLockResult = z.infer<typeof resultSchema>;
export type ApplyPaletteLockResult = z.infer<typeof paletteLockResultSchema>;
export type PaletteLockListResult = z.infer<typeof paletteLockListResultSchema>;

export const editingContract = {
  applyPaletteLock: oc
    .errors(paletteLockErrors)
    .input(applyPaletteLockInputSchema)
    .output(resultSchema),
  listPaletteLockResults: oc
    .errors(paletteLockErrors)
    .input(projectAssetsInputSchema)
    .output(z.array(resultSchema)),
  paletteLockPreview: oc
    .errors({ ARTIFACT_UNAVAILABLE: paletteLockErrors.ARTIFACT_UNAVAILABLE })
    .input(importedSourceInputSchema)
    .output(z.string().startsWith("data:image/png;base64,")),
};
