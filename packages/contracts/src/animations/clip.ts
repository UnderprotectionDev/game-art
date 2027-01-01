import { z } from "zod";

import {
  VIEW_SIZE_MAX,
  VIEW_SIZE_MIN,
  viewIntentSchema,
} from "../characters/view-intent";
import { trimUnicodeWhitespace } from "../text";

const pose = z.number().int().min(0).max(3);
const replacementTarget = z.strictObject({
  clipJobId: z.uuid(),
  clipResultId: z.uuid(),
  pose,
});
const replacementResult = z.strictObject({
  jobId: z.uuid(),
  resultId: z.uuid(),
});
const clipPreset = z.enum(["walk", "custom"]);
const clipPlays = z.enum(["loop", "once"]);
/** One frame of an approved clip Revision. */
const stepFrame = z.strictObject({
  assetId: z.uuid(),
  revisionId: z.uuid(),
  /** Its place among the frames that play, from 1. */
  frame: z.number().int().min(1).max(255),
});
const reskinSelection = z.strictObject({
  frame: stepFrame.extend({ frame: stepFrame.shape.frame.max(128) }),
  send: z.enum(["both", "character", "motion"]),
});
export const clipOptions = z.strictObject({
  preset: clipPreset,
  name: z.string().overwrite(trimUnicodeWhitespace).min(1).max(80),
  frames: z.literal([4, 6, 8]),
  plays: clipPlays,
  /** One direction of a character. The clips of one action share `name`. */
  view: viewIntentSchema.optional(),
  /** A frame of the same action in another direction. It is sent as a second
   * picture and gives the step only. */
  step: stepFrame.optional(),
  reskin: reskinSelection.optional(),
});
export type ClipOptions = z.infer<typeof clipOptions>;
export const motionSchema = z.union([
  clipPreset,
  z.strictObject({
    clip: clipOptions.refine(
      ({ reskin, preset, view, step }) =>
        reskin === undefined ||
        (preset === "custom" && view === undefined && step === undefined),
      "A reskin uses a description and its own approved motion frame."
    ),
  }),
  z.strictObject({ replacement: replacementTarget }),
]);
export function motionClipOptions(
  motion: z.infer<typeof motionSchema> | undefined
) {
  return typeof motion === "object" && "clip" in motion
    ? motion.clip
    : undefined;
}
export function motionReplacement(
  motion: z.infer<typeof motionSchema> | undefined
) {
  return typeof motion === "object" && "replacement" in motion
    ? motion.replacement
    : undefined;
}
interface Size {
  width: number;
  height: number;
}
/** Every pose of a clip is as large as its character. A picture that is no
 * sprite of a usual size gets 64 × 64 poses. */
export function motionSettings(character?: Size) {
  const edge = Math.max(character?.width ?? 0, character?.height ?? 0);
  const side = edge >= VIEW_SIZE_MIN && edge <= VIEW_SIZE_MAX ? edge : 64;
  return {
    artType: "pixelArt",
    targetSize: { width: side, height: side },
    grid: "none",
    transparentBackground: true,
  } as const;
}
export function isMotionSize(size: Size | null | undefined) {
  return (
    size !== null &&
    size !== undefined &&
    size.width === size.height &&
    size.width >= VIEW_SIZE_MIN &&
    size.width <= VIEW_SIZE_MAX
  );
}

const clipIdentity = z.strictObject({
  projectId: z.uuid(),
  jobId: z.uuid(),
  resultId: z.uuid(),
});
export const clipPreviewInputSchema = clipIdentity.extend({
  replacement: replacementResult.optional(),
});
export type ClipPreviewInput = z.infer<typeof clipPreviewInputSchema>;

const replacementChoice = z.enum([
  "generated",
  "fullHeadCore",
  "scaledHeadCore",
  "partialHeadCore",
]);
export type ReplacementChoice = z.infer<typeof replacementChoice>;

export const clipReviewEditInputSchema = z.strictObject({
  clip: clipIdentity,
  action: z.discriminatedUnion("type", [
    z.strictObject({
      type: z.literal("setKeyframe"),
      pose,
      selected: z.boolean(),
    }),
    z.strictObject({
      type: z.literal("setProblem"),
      pose,
      marked: z.boolean(),
    }),
    z.strictObject({
      type: z.literal("applyReplacement"),
      result: replacementResult,
      previousResultId: z.uuid(),
      choice: replacementChoice,
      identityApproved: z.literal(true),
      poseApproved: z.literal(true),
    }),
    z.strictObject({
      type: z.literal("rejectReplacement"),
      result: replacementResult,
    }),
  ]),
});
export type ClipReviewEditInput = z.infer<typeof clipReviewEditInputSchema>;

const groundRow = z
  .number()
  .int()
  .min(1)
  .max(VIEW_SIZE_MAX - 2);
const frameMetadata = z.strictObject({ groundRow });
const png = z.string().startsWith("data:image/png;base64,");
function clipPreviewWith<Frame extends z.ZodType<{ groundRow: number }>>(
  frame: Frame
) {
  return z.strictObject({
    poses: z.array(frame.nullable()).length(4),
    /** The side of every pose in px. */
    size: z.number().int().min(VIEW_SIZE_MIN).max(VIEW_SIZE_MAX),
    referenceRevisionId: z.uuid(),
    paletteId: z.uuid().nullable(),
    playbackCells: z.union([
      z.array(pose).length(4),
      z.array(pose).length(6),
      z.array(pose).length(8),
    ]),
    plays: clipPlays.default("loop"),
    keyframes: z.array(z.boolean()).length(4),
    problems: z.array(z.boolean()).length(4),
    appliedResults: z.array(replacementResult.nullable()).length(4),
    rejectedResults: z.array(replacementResult.nullable()).length(4),
    replacement: z
      .strictObject({
        pose,
        generated: frame,
        headCore: z
          .strictObject({
            full: frame.nullable(),
            scaled: frame.nullable(),
            partial: frame.nullable(),
          })
          .nullable(),
      })
      .nullable(),
  });
}

function previewFrame() {
  return frameMetadata.extend({ png });
}

export const clipPreviewSchema = clipPreviewWith(previewFrame()).extend({
  sheet: png,
});
export type ClipPreview = z.infer<typeof clipPreviewSchema>;

export const nativeClipPreviewSchema = clipPreviewWith(frameMetadata);
