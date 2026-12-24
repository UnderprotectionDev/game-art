import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict, optionalActionId } from "../action-id";

const paletteNameSchema = z
  .string()
  .refine((name) => name.trim().length > 0, "Enter a palette name.");
const paletteColorsSchema = z
  .array(
    z
      .string()
      .length(7)
      .regex(/^#[0-9a-fA-F]{6}$/u)
  )
  .min(1)
  .refine(
    (colors) =>
      new Set(colors.map((color) => color.toLowerCase())).size ===
      colors.length,
    "Enter distinct colors."
  );

export const listPalettesInputSchema = z.strictObject({ projectId: z.uuid() });
export const savePaletteInputSchema = listPalettesInputSchema.extend({
  actionId: optionalActionId,
  editingId: z.uuid().optional(),
  name: paletteNameSchema,
  colors: paletteColorsSchema,
});
export const paletteSchema = z.strictObject({
  id: z.uuid(),
  name: paletteNameSchema,
  colors: paletteColorsSchema,
});
export const paletteErrorSchema = z.enum([
  "ACTION_CONFLICT",
  "PROJECT_REQUIRED",
  "INVALID_NAME",
  "INVALID_COLORS",
  "RECORD_NOT_FOUND",
  "INPUT_TOO_LARGE",
  "WRITE_FAILED",
  "READ_FAILED",
]);
export const paletteErrors = {
  ACTION_CONFLICT: actionConflict,
  PROJECT_REQUIRED: { message: "Open the project first." },
  INVALID_NAME: { message: "Enter a palette name." },
  INVALID_COLORS: {
    message: "Enter distinct RGB hex colors, such as #123ABC.",
  },
  RECORD_NOT_FOUND: { message: "The selected Palette no longer exists." },
  INPUT_TOO_LARGE: {
    message:
      "This palette would make the Style Profile too large for generation. Use fewer colors or shorten the profile.",
  },
  WRITE_FAILED: {
    message:
      "Could not save the palette. Check storage and permissions, then retry.",
  },
  READ_FAILED: {
    message: "Could not read saved palettes. Check the project files.",
  },
};
export const savePaletteResultSchema = z.union([
  z.strictObject({ Ok: paletteSchema }),
  z.strictObject({ Err: paletteErrorSchema }),
]);
const damagedPaletteSchema = z.strictObject({
  paletteId: z.uuid(),
  recordPath: z.string().min(1),
  reason: z.enum(["invalidRecord", "unsupportedVersion"]),
});
const paletteListSchema = z.strictObject({
  palettes: z.array(paletteSchema),
  damaged: z.array(damagedPaletteSchema),
});
export const listPalettesResultSchema = z.union([
  z.strictObject({ Ok: paletteListSchema }),
  z.strictObject({ Err: paletteErrorSchema }),
]);
export type ListPalettesInput = z.infer<typeof listPalettesInputSchema>;
export type SavePaletteInput = z.infer<typeof savePaletteInputSchema>;
export type Palette = z.infer<typeof paletteSchema>;
export type DamagedPalette = z.infer<typeof damagedPaletteSchema>;
export type PaletteList = z.infer<typeof paletteListSchema>;
export type SavePaletteResult = z.infer<typeof savePaletteResultSchema>;
export type ListPalettesResult = z.infer<typeof listPalettesResultSchema>;

export const stylesContract = {
  savePalette: oc
    .errors(paletteErrors)
    .input(savePaletteInputSchema)
    .output(paletteSchema),
  listPalettes: oc
    .errors(paletteErrors)
    .input(listPalettesInputSchema)
    .output(paletteListSchema),
};
