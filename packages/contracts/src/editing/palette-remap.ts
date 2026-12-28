import { oc } from "@orpc/contract";
import { z } from "zod";

import { optionalActionId } from "../action-id";
import { resultMetadataSchema } from "../assets/candidate";
import {
  importedSourceInputSchema,
  projectAssetsInputSchema,
} from "../assets/import-png";
import { paletteSchema } from "../styles/palette";
import { preparationRequired } from "./manual-cleanup";
import { paletteLockErrors } from "./palette-lock";

const sha256Schema = z.string().regex(/^[0-9a-f]{64}$/u);
const pngSchema = z.string().startsWith("data:image/png;base64,");
export const paletteRemapInputSchema = importedSourceInputSchema.extend({
  paletteId: z.uuid(),
});
export const applyPaletteRemapInputSchema = z.strictObject({
  actionId: optionalActionId,
  remap: paletteRemapInputSchema,
  expectedSha256: sha256Schema,
});
const resultSchema = z.strictObject({
  candidate: resultMetadataSchema,
  inputResultId: z.uuid(),
  palette: paletteSchema,
});
const previewMetadataSchema = z.strictObject({
  sha256: sha256Schema,
  changed: z.boolean(),
});
const previewSchema = previewMetadataSchema.extend({
  beforePng: pngSchema,
  afterPng: pngSchema,
});
export const paletteRemapErrorSchema = z.enum([
  "ACTION_CONFLICT",
  "PROJECT_REQUIRED",
  "PALETTE_UNAVAILABLE",
  "ARTIFACT_UNAVAILABLE",
  "PREPARATION_REQUIRED",
  "WRITE_FAILED",
  "PROCESSING_LIMIT",
  "STALE_PREVIEW",
  "NO_CHANGES",
]);
export const paletteRemapErrors = {
  ...paletteLockErrors,
  PREPARATION_REQUIRED: preparationRequired,
  WRITE_FAILED: {
    message:
      "Could not save the remapped candidate. Check storage and permissions.",
  },
  NO_CHANGES: {
    message: "All visible colors already match this palette.",
  },
  STALE_PREVIEW: {
    message: "The palette preview changed. Preview again before applying.",
  },
};
export const paletteRemapPreviewMetadataResultSchema = z.union([
  z.strictObject({ Ok: previewMetadataSchema }),
  z.strictObject({ Err: paletteRemapErrorSchema }),
]);
export const paletteRemapPreviewResultSchema = z.union([
  z.strictObject({ Ok: previewSchema }),
  z.strictObject({ Err: paletteRemapErrorSchema }),
]);
export const paletteRemapResultSchema = z.union([
  z.strictObject({ Ok: resultSchema }),
  z.strictObject({ Err: paletteRemapErrorSchema }),
]);
export const paletteRemapListResultSchema = z.union([
  z.strictObject({ Ok: z.array(resultSchema) }),
  z.strictObject({ Err: paletteRemapErrorSchema }),
]);
export type PaletteRemapInput = z.infer<typeof paletteRemapInputSchema>;
export type ApplyPaletteRemapInput = z.infer<
  typeof applyPaletteRemapInputSchema
>;
export type PaletteRemapResult = z.infer<typeof resultSchema>;
export type ApplyPaletteRemapResult = z.infer<typeof paletteRemapResultSchema>;
export type PaletteRemapListResult = z.infer<
  typeof paletteRemapListResultSchema
>;
export type PaletteRemapPreviewResult = z.infer<
  typeof paletteRemapPreviewResultSchema
>;

export const paletteRemapContract = {
  previewPaletteRemap: oc
    .errors(paletteRemapErrors)
    .input(paletteRemapInputSchema)
    .output(previewSchema),
  applyPaletteRemap: oc
    .errors(paletteRemapErrors)
    .input(applyPaletteRemapInputSchema)
    .output(resultSchema),
  listPaletteRemapResults: oc
    .errors(paletteRemapErrors)
    .input(projectAssetsInputSchema)
    .output(z.array(resultSchema)),
  paletteRemapPreview: oc
    .errors({ ARTIFACT_UNAVAILABLE: paletteRemapErrors.ARTIFACT_UNAVAILABLE })
    .input(importedSourceInputSchema)
    .output(pngSchema),
};
