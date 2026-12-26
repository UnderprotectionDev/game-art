import { z } from "zod";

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
export const motionSchema = z.union([
  z.enum(["walk", "custom"]),
  z.strictObject({ replacement: replacementTarget }),
]);
export const motionSettings = {
  artType: "pixelArt",
  targetSize: { width: 64, height: 64 },
  grid: "none",
  transparentBackground: true,
} as const;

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

const groundRow = z.number().int().min(1).max(62);
function clipPreviewWith<Png extends z.ZodType>(png: Png) {
  const frame = z.strictObject({ png, groundRow });
  return z.strictObject({
    poses: z.array(frame).length(4),
    playbackCells: z.array(pose).length(8),
    keyframes: z.array(z.boolean()).length(4),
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

export const clipPreviewSchema = clipPreviewWith(
  z.string().startsWith("data:image/png;base64,")
);
export type ClipPreview = z.infer<typeof clipPreviewSchema>;

export const nativeClipPreviewSchema = clipPreviewWith(
  z.array(z.number().int().min(0).max(255)).min(1)
);
