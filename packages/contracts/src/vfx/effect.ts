import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict, optionalActionId } from "../action-id";
import { projectAssetsInputSchema } from "../assets/import-png";
import { PROMPT_MAX_UTF16_UNITS } from "../jobs/job";
import { vfxIntentSchema, vfxPartRoleSchema, vfxTargetSizes } from "./intent";

const count = z.number().int().nonnegative();
const colour = z.string().regex(/^#[0-9A-F]{6}$/u);
/** SHA-256 of a PNG in the answer's `pictures`. */
const picture = z.string().length(64);
const png = z.string().startsWith("data:image/png;base64,");
const pictures = z.record(picture, png);
/** The native binding returns the PNGs in this order, beside the JSON. */
const pictureOrder = z.array(picture);

export const vfxSendPreviewInputSchema = projectAssetsInputSchema.extend({
  prompt: z.string().max(PROMPT_MAX_UTF16_UNITS),
  targetSize: z.literal(vfxTargetSizes),
  vfx: vfxIntentSchema,
});
export type VfxSendPreviewInput = z.infer<typeof vfxSendPreviewInputSchema>;

/** What every request of the job sends, without sending it. */
const nativeVfxSendPreviewSchema = z.strictObject({
  /** The joined parts; null for a text-only effect. */
  image: z
    .strictObject({
      name: z.literal("spell-parts.png"),
      width: count,
      height: count,
      picture,
    })
    .nullable(),
  /** The text, word for word. One entry for each paragraph. */
  text: z.array(z.string()),
  /** Asked for when Codex can't draw a transparent background. */
  fallbackBackground: colour,
  pictures: pictureOrder,
});
export const vfxSendPreviewSchema = nativeVfxSendPreviewSchema.extend({
  pictures,
});
export type VfxSendPreview = z.infer<typeof vfxSendPreviewSchema>;

export const vfxEffectInputSchema = projectAssetsInputSchema.extend({
  jobId: z.uuid(),
  /** A generated effect, or a Candidate made from one on this Mac. */
  resultId: z.uuid(),
});
export type VfxEffectInput = z.infer<typeof vfxEffectInputSchema>;

/** What an edit does to every frame. Each edit starts from saved pixels, so
 * the steps never add up. */
export const vfxRecipeSchema = z.strictObject({
  /** Colours nearer to the removed background than this take the nearest own
   * colour. Never changes alpha. */
  edgeColour: z.number().int().min(0).max(100).nullable(),
  opacity: z.number().int().min(5).max(100),
  /** Percent of the drawn size. The picture keeps its size. */
  scale: z.number().int().min(25).max(100),
});
export type VfxRecipe = z.infer<typeof vfxRecipeSchema>;

const candidateSchema = z.strictObject({
  resultId: z.uuid(),
  /** Null for the effect the AI drew. */
  parentResultId: z.uuid().nullable(),
  /** Null for the effect the AI drew. */
  recipe: vfxRecipeSchema.nullable(),
});
export type VfxCandidate = z.infer<typeof candidateSchema>;

const measureSchema = z.strictObject({
  visible: count,
  /** Pixels that are neither fully clear nor fully solid. */
  soft: count,
  /** Pixels that still hold the removed background's colour. */
  rim: count,
  /** Own pixels an edit recoloured. */
  ownColourLost: count,
  /** Pixels whose alpha an edge colour edit changed. */
  transparencyChanged: count,
  /** Soft pixels a cutoff would erase. */
  cutoffErases: count,
  touchesEdge: z.boolean(),
  /** One-pixel lines a smaller scale breaks. */
  brokenLines: count,
});
export type VfxMeasure = z.infer<typeof measureSchema>;

const ownColourSchema = z.strictObject({
  colour,
  /** The part it came from; null when it was read from the effect. */
  part: z
    .strictObject({ resultId: z.uuid(), role: vfxPartRoleSchema })
    .nullable(),
});

/** In picture pixels. */
const boxSchema = z.strictObject({
  x: count,
  y: count,
  width: count.positive(),
  height: count.positive(),
});

const effectSchema = z.strictObject({
  jobId: z.uuid(),
  resultId: z.uuid(),
  /** From the effect the AI drew to this one. */
  lineage: z.array(candidateSchema).min(1),
  pictureSize: count.positive(),
  plays: z.enum(["loop", "once"]),
  frames: z
    .array(
      z.strictObject({
        durationMs: count.positive(),
        picture,
        /** The cell of the untouched AI sheet. */
        source: picture,
        /** Only the rim; null without one. */
        rim: picture.nullable(),
        /** Around the top of the rim, where the eye finds it first; null
         * without one. */
        rimBox: boxSchema.nullable(),
        /** Alpha as grey. */
        alpha: picture,
        /** What a cutoff would leave. An example that is never saved. */
        cutoff: picture,
        measure: measureSchema,
      })
    )
    .min(1)
    .max(8),
  /** Null while fewer than two frames play. */
  loopJump: z.boolean().nullable(),
  source: z.strictObject({
    resultId: z.uuid(),
    width: count.positive(),
    height: count.positive(),
    /** The flat colour Codex drew behind the effect, or null for alpha. */
    background: colour.nullable(),
  }),
  /** Null when there is no identified matte to clean. */
  edge: z
    .strictObject({
      /** The lowest limit that reaches the first own colour. */
      suggested: z.number().int().min(0).max(100),
      ownColours: z.array(ownColourSchema).min(1),
      /** Index of the own colour nearest to the removed background. */
      nearestOwnColour: count,
      /** Matte detected in pixels that already had partial alpha. */
      embeddedMatte: colour.optional(),
    })
    .nullable(),
});
const nativeVfxEffectSchema = effectSchema.extend({ pictures: pictureOrder });
export const vfxEffectSchema = effectSchema.extend({ pictures });
export type VfxEffect = z.infer<typeof vfxEffectSchema>;

export const vfxEditInputSchema = vfxEffectInputSchema.extend({
  recipe: vfxRecipeSchema,
});
export type VfxEditInput = z.infer<typeof vfxEditInputSchema>;

const editSchema = z.strictObject({
  frames: z.array(
    z.strictObject({
      picture,
      /** The colour the edit took away; null without a change. */
      taken: picture.nullable(),
      /** Around the longest line a smaller scale breaks; null without one. */
      brokenLine: boxSchema.nullable(),
      measure: measureSchema,
    })
  ),
  recoloured: z.array(
    z.strictObject({
      /** Index into the effect's own colours. */
      ownColour: count,
      /** Frame numbers from 1. */
      frames: z.array(count.positive()).min(1),
      pixels: count.positive(),
    })
  ),
});
const nativeVfxEditSchema = editSchema.extend({ pictures: pictureOrder });
export const vfxEditSchema = editSchema.extend({ pictures });
export type VfxEdit = z.infer<typeof vfxEditSchema>;

export const saveVfxEditInputSchema = vfxEditInputSchema.extend({
  /** An identical retry returns the verified Candidate. */
  operationId: optionalActionId.unwrap(),
});
export type SaveVfxEditInput = z.infer<typeof saveVfxEditInputSchema>;

export const vfxCandidatesInputSchema = vfxEffectInputSchema.omit({
  resultId: true,
});
export type VfxCandidatesInput = z.infer<typeof vfxCandidatesInputSchema>;
const candidatesSchema = z.array(candidateSchema);

export const vfxErrors = {
  PROJECT_REQUIRED: { message: "Open the project first." },
  PART_UNAVAILABLE: {
    message: "A saved part can't be read. Check the project files.",
  },
  EFFECT_UNAVAILABLE: {
    message: "This effect can't be read. Check the project files.",
  },
  SHEET_INVALID: {
    message:
      "The sheet can't be cut into its frames. Look for an empty frame, art taller than a frame or a background that isn't one flat colour.",
  },
  EDIT_INVALID: { message: "This edit would leave nothing to see." },
  ACTION_CONFLICT: actionConflict,
  WRITE_FAILED: {
    message: "Could not save the Candidate. Check storage and permissions.",
  },
};
const err = z.strictObject({
  Err: z.enum([
    "PROJECT_REQUIRED",
    "PART_UNAVAILABLE",
    "EFFECT_UNAVAILABLE",
    "SHEET_INVALID",
    "EDIT_INVALID",
    "ACTION_CONFLICT",
    "WRITE_FAILED",
  ]),
});
function resultOf<Ok extends z.ZodType>(ok: Ok) {
  return z.union([z.strictObject({ Ok: ok }), err]);
}
export const nativeVfxSendPreviewResultSchema = resultOf(
  nativeVfxSendPreviewSchema
);
export const nativeVfxEffectResultSchema = resultOf(nativeVfxEffectSchema);
export const nativeVfxEditResultSchema = resultOf(nativeVfxEditSchema);
export const saveVfxEditResultSchema = resultOf(candidateSchema);
export const vfxCandidatesResultSchema = resultOf(candidatesSchema);

export type VfxResult<Ok> = { Ok: Ok } | z.infer<typeof err>;

export const vfxContract = {
  sendPreview: oc
    .errors(vfxErrors)
    .input(vfxSendPreviewInputSchema)
    .output(vfxSendPreviewSchema),
  candidates: oc
    .errors(vfxErrors)
    .input(vfxCandidatesInputSchema)
    .output(candidatesSchema),
  open: oc
    .errors(vfxErrors)
    .input(vfxEffectInputSchema)
    .output(vfxEffectSchema),
  previewEdit: oc
    .errors(vfxErrors)
    .input(vfxEditInputSchema)
    .output(vfxEditSchema),
  saveEdit: oc
    .errors(vfxErrors)
    .input(saveVfxEditInputSchema)
    .output(candidateSchema),
};
