import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict, optionalActionId } from "../action-id";
import { resultMetadataSchema } from "../assets/candidate";
import { importedSourceInputSchema } from "../assets/import-png";

const byte = z.number().int().min(0).max(255);
export const colorVariantRgbSchema = z.tuple([byte, byte, byte]);
const coordinate = z.number().int().min(0).max(16_384);
const positive = coordinate.min(1);
export const localSeedSchema = z
  .string()
  .regex(/^(?:0|[1-9][0-9]{0,19})$/u)
  .refine((value) => value.length < 20 || value <= "18446744073709551615");
export const colorVariantMaskSchema = z
  .strictObject({
    x: coordinate,
    y: coordinate,
    width: positive,
    height: positive,
  })
  .nullable();
export const materialVariationSchema = z.strictObject({
  materialId: z
    .string()
    .regex(/^[A-Za-z0-9._-]{1,128}$/u)
    .refine((value) => value.trim() === value),
  seed: localSeedSchema,
});
export const colorVariantInputSchema = importedSourceInputSchema.extend({
  mappings: z
    .array(
      z.strictObject({
        source: colorVariantRgbSchema,
        target: colorVariantRgbSchema,
      })
    )
    .min(1)
    .max(256)
    .refine(
      (entries) =>
        new Set(entries.map(({ source }) => source.join(","))).size ===
        entries.length
    ),
  mask: colorVariantMaskSchema,
  material: materialVariationSchema.nullable(),
});
export const saveColorVariantInputSchema = z.strictObject({
  actionId: optionalActionId,
  input: colorVariantInputSchema,
  expectedSha256: resultMetadataSchema.shape.sha256,
});
const metadata = z.strictObject({
  width: positive,
  height: positive,
  sha256: resultMetadataSchema.shape.sha256,
  matchedPixels: z.number().int().nonnegative(),
  changedPixels: z.number().int().nonnegative(),
});
const png = z.string().startsWith("data:image/png;base64,");
const preview = metadata.extend({ png, matchesPng: png });

export const colorVariantErrors = {
  ACTION_CONFLICT: actionConflict,
  PROJECT_REQUIRED: { message: "Open the project first." },
  ARTIFACT_UNAVAILABLE: {
    message: "The saved input or color variant is unavailable.",
  },
  INVALID_SELECTION: {
    message:
      "Choose unique source colors, valid mask coordinates and a valid material seed.",
  },
  PROCESSING_LIMIT: {
    message: "The image exceeds the local processing budget.",
  },
  STALE_PREVIEW: { message: "The preview changed; review it again." },
  WRITE_FAILED: { message: "Could not save the color variant." },
};
export const colorVariantErrorSchema = z.enum([
  "ACTION_CONFLICT",
  "PROJECT_REQUIRED",
  "ARTIFACT_UNAVAILABLE",
  "INVALID_SELECTION",
  "PROCESSING_LIMIT",
  "STALE_PREVIEW",
  "WRITE_FAILED",
]);
const err = z.strictObject({ Err: colorVariantErrorSchema });
export const colorVariantPreviewMetadataResultSchema = z.union([
  z.strictObject({ Ok: metadata }),
  err,
]);
export const colorVariantPreviewResultSchema = z.union([
  z.strictObject({ Ok: preview }),
  err,
]);
export const colorVariantResultSchema = z.union([
  z.strictObject({ Ok: resultMetadataSchema }),
  err,
]);
export const colorVariantListResultSchema = z.union([
  z.strictObject({ Ok: z.array(resultMetadataSchema) }),
  err,
]);
export type ColorVariantInput = z.infer<typeof colorVariantInputSchema>;
export type SaveColorVariantInput = z.infer<typeof saveColorVariantInputSchema>;
export type ColorVariantPreviewResult = z.infer<
  typeof colorVariantPreviewResultSchema
>;
export type ColorVariantResult = z.infer<typeof colorVariantResultSchema>;
export type ColorVariantListResult = z.infer<
  typeof colorVariantListResultSchema
>;

export const colorVariantContract = {
  previewColorVariant: oc
    .errors(colorVariantErrors)
    .input(colorVariantInputSchema)
    .output(preview),
  applyColorVariant: oc
    .errors(colorVariantErrors)
    .input(saveColorVariantInputSchema)
    .output(resultMetadataSchema),
  listColorVariants: oc
    .errors(colorVariantErrors)
    .input(importedSourceInputSchema)
    .output(z.array(resultMetadataSchema)),
  colorVariantPreview: oc
    .errors({ ARTIFACT_UNAVAILABLE: colorVariantErrors.ARTIFACT_UNAVAILABLE })
    .input(importedSourceInputSchema)
    .output(png),
};
