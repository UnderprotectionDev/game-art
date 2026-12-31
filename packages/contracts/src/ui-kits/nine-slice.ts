import { oc } from "@orpc/contract";
import { z } from "zod";

import { projectAssetsInputSchema } from "../assets/import-png";

/** The largest panel a preview can draw, in PNG pixels per side. */
export const NINE_SLICE_MAX_SIZE = 4096;

const pixels = z.number().int().positive();
const margin = z.number().int().min(0).max(NINE_SLICE_MAX_SIZE);
/** How the pixels between two corners fill a wider or taller panel. */
const fillSchema = z.enum(["stretch", "tile", "tileFit"]);
export type NineSliceFill = z.infer<typeof fillSchema>;

/** Margins in PNG pixels. The four corners they cut keep their pixels. */
export const nineSliceSettingsSchema = z.strictObject({
  left: margin,
  top: margin,
  right: margin,
  bottom: margin,
  /** Fills the top edge, the bottom edge and the centre from left to right. */
  across: fillSchema,
  /** Fills the left edge, the right edge and the centre from top to bottom. */
  down: fillSchema,
  centre: z.enum(["draw", "empty"]),
});
export type NineSliceSettings = z.infer<typeof nineSliceSettingsSchema>;

/** The approved Revisions that share one set of margins: the panel alone, or
 * the approved states of one button. */
const revisionIds = z
  .array(z.uuid())
  .min(1)
  .max(3)
  .refine((ids) => new Set(ids).size === ids.length, "Name each Revision once");

export const nineSliceMarginsInputSchema = projectAssetsInputSchema.extend({
  revisionIds,
});
export type NineSliceMarginsInput = z.infer<typeof nineSliceMarginsInputSchema>;

export const saveNineSliceInputSchema = nineSliceMarginsInputSchema.extend({
  settings: nineSliceSettingsSchema,
});
export type SaveNineSliceInput = z.infer<typeof saveNineSliceInputSchema>;

export const drawNineSliceInputSchema = projectAssetsInputSchema.extend({
  revisionId: z.uuid(),
  settings: nineSliceSettingsSchema,
  width: pixels.max(NINE_SLICE_MAX_SIZE),
  height: pixels.max(NINE_SLICE_MAX_SIZE),
});
export type DrawNineSliceInput = z.infer<typeof drawNineSliceInputSchema>;

const nineSliceMarginsSchema = z.strictObject({
  /** In the order of the input. */
  pictures: z.array(
    z.strictObject({ revisionId: z.uuid(), width: pixels, height: pixels })
  ),
  /** Null until every Revision in the input has the same saved settings. */
  saved: nineSliceSettingsSchema.nullable(),
  /** Where the lines start while nothing is saved. */
  proposal: z.strictObject({
    settings: nineSliceSettingsSchema,
    /** Another Revision's saved margins, or null for a guess from the corners. */
    fromRevisionId: z.uuid().nullable(),
  }),
});
export type NineSliceMargins = z.infer<typeof nineSliceMarginsSchema>;

const nineSliceErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "REVISION_UNAVAILABLE",
  "MARGINS_DO_NOT_FIT",
  "WRITE_FAILED",
  "DRAW_FAILED",
  "READ_FAILED",
]);
const nineSliceErrors = {
  PROJECT_REQUIRED: { message: "Open the project first." },
  REVISION_UNAVAILABLE: {
    message: "This approved PNG can't be read. Check the project files.",
  },
  MARGINS_DO_NOT_FIT: { message: "The margins do not fit this size." },
  WRITE_FAILED: {
    message: "Could not save the margins. Check storage and permissions.",
  },
  DRAW_FAILED: {
    message: "Could not process the picture at this size.",
  },
  READ_FAILED: {
    message: "Could not read the saved margins. Check the project files.",
  },
};

const err = z.strictObject({ Err: nineSliceErrorSchema });
export const nineSliceMarginsResultSchema = z.union([
  z.strictObject({ Ok: nineSliceMarginsSchema }),
  err,
]);
export type NineSliceMarginsResult = z.infer<
  typeof nineSliceMarginsResultSchema
>;

const drawingSchema = z.strictObject({ width: pixels, height: pixels });
/** The native answer; its picture travels next to it as a buffer. */
export const nativeNineSliceDrawingResultSchema = z.union([
  z.strictObject({ Ok: drawingSchema }),
  err,
]);
const nineSliceDrawingSchema = drawingSchema.extend({
  image: z.string().startsWith("data:image/png;base64,"),
});
export type NineSliceDrawing = z.infer<typeof nineSliceDrawingSchema>;
export type NineSliceDrawingResult =
  | { Ok: NineSliceDrawing }
  | z.infer<typeof err>;

export const uiKitsContract = {
  margins: oc
    .errors(nineSliceErrors)
    .input(nineSliceMarginsInputSchema)
    .output(nineSliceMarginsSchema),
  saveMargins: oc
    .errors(nineSliceErrors)
    .input(saveNineSliceInputSchema)
    .output(nineSliceMarginsSchema),
  drawNineSlice: oc
    .errors(nineSliceErrors)
    .input(drawNineSliceInputSchema)
    .output(nineSliceDrawingSchema),
};
