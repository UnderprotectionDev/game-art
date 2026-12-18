import { oc } from "@orpc/contract";
import { z } from "zod";

import { artTypeSchema } from "../jobs/art-type";
import { approvedRevisionSchema } from "../projects/project";

export const styleProfileRulesLimit = 2000;
export const referenceNameLimit = 80;
const referenceNamesSchema = z.record(
  z.uuid(),
  z
    .string()
    .trim()
    .min(1)
    .refine((name) => name.length <= referenceNameLimit)
);

const profileFields = z.strictObject({
  name: z
    .string()
    .refine((name) => name.trim().length > 0, "Enter a style profile name."),
  rules: z.string(),
  artType: artTypeSchema,
  paletteId: z.uuid().nullable(),
  paletteLock: z.boolean(),
  referenceNames: referenceNamesSchema.optional(),
});

const validLock = (profile: {
  paletteId: string | null;
  paletteLock: boolean;
}) => !profile.paletteLock || profile.paletteId !== null;

export const getStyleProfileInputSchema = z.strictObject({
  projectId: z.uuid(),
});
export const saveStyleProfileInputSchema = profileFields
  .extend({
    projectId: z.uuid(),
    referenceRevisionId: z.uuid().nullable(),
    editingId: z.uuid().optional(),
  })
  .refine(validLock, "Choose a saved palette before enabling Palette Lock.");
export const styleProfileSchema = profileFields
  .extend({
    id: z.uuid(),
    reference: approvedRevisionSchema.nullable(),
  })
  .refine(validLock);
export const styleProfileErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "INVALID_NAME",
  "INVALID_PALETTE",
  "INVALID_REFERENCE",
  "INVALID_REFERENCE_NAME",
  "RULES_TOO_LONG",
  "INPUT_TOO_LARGE",
  "ALREADY_EXISTS",
  "RECORD_NOT_FOUND",
  "WRITE_FAILED",
  "READ_FAILED",
]);
export const styleProfileErrors = {
  PROJECT_REQUIRED: { message: "Open the project first." },
  INVALID_NAME: { message: "Enter a style profile name." },
  INVALID_PALETTE: {
    message: "Choose an available saved palette before enabling Palette Lock.",
  },
  INVALID_REFERENCE: {
    message: "The selected approved Revision is unavailable.",
  },
  INVALID_REFERENCE_NAME: {
    message: "Choose an approved Revision and enter a valid reference name.",
  },
  RULES_TOO_LONG: {
    message: `Use at most ${styleProfileRulesLimit} characters for the style rules.`,
  },
  INPUT_TOO_LARGE: {
    message:
      "The Style Profile is too large for generation. Shorten the profile name or rules, or choose a smaller palette.",
  },
  ALREADY_EXISTS: { message: "This project already has a Style Profile." },
  RECORD_NOT_FOUND: { message: "The selected Style Profile no longer exists." },
  WRITE_FAILED: {
    message:
      "Could not save the Style Profile. Check storage and permissions, then retry.",
  },
  READ_FAILED: {
    message: "Could not read the Style Profile. Check the project files.",
  },
};
export const saveStyleProfileResultSchema = z.union([
  z.strictObject({ Ok: styleProfileSchema }),
  z.strictObject({ Err: styleProfileErrorSchema }),
]);
export const getStyleProfileResultSchema = z.union([
  z.strictObject({ Ok: styleProfileSchema.nullable() }),
  z.strictObject({ Err: styleProfileErrorSchema }),
]);

export type StyleProfile = z.infer<typeof styleProfileSchema>;
export type GetStyleProfileInput = z.infer<typeof getStyleProfileInputSchema>;
export type SaveStyleProfileInput = z.infer<typeof saveStyleProfileInputSchema>;
export type GetStyleProfileResult = z.infer<typeof getStyleProfileResultSchema>;
export type SaveStyleProfileResult = z.infer<
  typeof saveStyleProfileResultSchema
>;

export const styleProfileContract = {
  saveStyleProfile: oc
    .errors(styleProfileErrors)
    .input(saveStyleProfileInputSchema)
    .output(styleProfileSchema),
  getStyleProfile: oc
    .errors(styleProfileErrors)
    .input(getStyleProfileInputSchema)
    .output(styleProfileSchema.nullable()),
};
