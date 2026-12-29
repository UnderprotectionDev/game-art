import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict } from "../action-id";
import { clipOptions, motionSettings } from "../animations/clip";
import {
  clipAssetSchema,
  clipDocumentSchema,
  clipPixelLimit,
} from "../animations/clip-editor";
import {
  clipMatchInputSchema,
  clipMatchSchema,
  nativeClipMatchSchema,
  saveClipMatchInputSchema,
  savedClipMatchSchema,
} from "./clip-match";
import { facingSchema, viewPlanSchema } from "./view-intent";
import {
  characterPaletteSchema,
  characterViewsInputSchema,
  viewAnswersSchema,
  viewRejectionSchema,
} from "./views";

const groundLine = z.number().int().min(-clipPixelLimit).max(clipPixelLimit);

const directionClipSchema = z.strictObject({
  facing: facingSchema,
  approved: z
    .strictObject({
      assetId: z.uuid(),
      revision: clipAssetSchema.shape.active,
      groundY: groundLine,
    })
    .nullable(),
  /** The newest generated clip while it is not approved. A redraw of an
   * approved direction has both. */
  pending: z
    .discriminatedUnion("state", [
      z.strictObject({
        state: z.literal("inReview"),
        jobId: z.uuid(),
        resultId: z.uuid(),
        plan: viewPlanSchema,
        /** The clip rejected right before this one was drawn. */
        replaces: z
          .strictObject({
            resultId: z.uuid(),
            plan: viewPlanSchema,
            /** Null when the clip was set aside outside the direction review. */
            rejection: viewRejectionSchema.nullable(),
          })
          .optional(),
      }),
      z.strictObject({
        state: z.literal("rejected"),
        jobId: z.uuid(),
        resultId: z.uuid(),
        /** What the reason speaks of. */
        plan: viewPlanSchema,
        /** Null when the clip was set aside outside the direction review. */
        rejection: viewRejectionSchema.nullable(),
      }),
    ])
    .nullable(),
});
export type DirectionClip = z.infer<typeof directionClipSchema>;

const actionClipsSchema = z.strictObject({
  /** "Walk": the shared name of the action's clip requests. */
  action: clipOptions.shape.name,
  /** How the newest clip was asked for; null when its record is gone. */
  request: clipOptions
    .pick({ preset: true, frames: true, plays: true })
    .nullable(),
  /** What the next clip must follow. */
  plan: viewPlanSchema,
  targetSize: z.strictObject({
    width: z.literal(motionSettings.targetSize.width),
    height: z.literal(motionSettings.targetSize.height),
  }),
  /** The character's palette; a clip request must name it too. */
  palette: characterPaletteSchema.nullable(),
  /** The ground line of the direction approved first. */
  groundY: groundLine.nullable(),
  /** In the order of the compass. A facing without a clip is left out. */
  clips: z.array(directionClipSchema).max(8),
});
export type ActionClips = z.infer<typeof actionClipsSchema>;

const characterClipsSchema = z.strictObject({
  characterAssetId: z.uuid(),
  actions: z.array(actionClipsSchema),
  /** The project's clip Assets left out because a Revision can't be read. */
  damaged: z.number().int().min(0),
});
export type CharacterClips = z.infer<typeof characterClipsSchema>;

const directionClipInput = z.strictObject({
  projectId: z.uuid(),
  jobId: z.uuid(),
  resultId: z.uuid(),
});

export const approveDirectionClipInputSchema = directionClipInput.extend({
  /** Of the opened clip the user reviewed. */
  version: z.number().int().min(0),
  answers: viewAnswersSchema,
  /** The same ID returns what an earlier attempt already saved. */
  operationId: z.uuid(),
});
export type ApproveDirectionClipInput = z.infer<
  typeof approveDirectionClipInputSchema
>;

export const rejectDirectionClipInputSchema = directionClipInput.extend({
  rejection: viewRejectionSchema,
});
export type RejectDirectionClipInput = z.infer<
  typeof rejectDirectionClipInputSchema
>;

export const clipDirectionErrors = {
  PROJECT_REQUIRED: { message: "Open the project first." },
  CHARACTER_NOT_FOUND: {
    message: "This character has no approved image in the project.",
  },
  CHARACTER_UNSUPPORTED: {
    message:
      "Clips need an approved square pixel art character from 16 × 16 to 128 × 128 with at most 256 colors.",
  },
  CLIP_UNAVAILABLE: { message: "Could not read this clip or its record." },
  CLIP_MISSING: { message: "This direction has no clip to match." },
  CLIP_UNFINISHED: { message: "A frame of this clip has no picture yet." },
  EDIT_UNREADABLE: {
    message: "The saved edit of this clip can't be read. Its file is kept.",
  },
  CLIP_CHANGED: { message: "The clip changed. Review it again." },
  CLIP_OUTDATED: {
    message:
      "This clip was made from another view, camera, equipment or palette. Reject it and make it again.",
  },
  CLIP_BEING_MADE: {
    message:
      "This direction is being made again. Wait for the new clip or cancel its job.",
  },
  REVIEW_INCOMPLETE: { message: "Answer every question first." },
  ALREADY_APPROVED: { message: "This clip is already approved." },
  ACTION_CONFLICT: actionConflict,
  DISK_FULL: { message: "The disk is full." },
  WRITE_FAILED: {
    message:
      "Could not save the change. Check storage and folder permissions, then try again.",
  },
};
export const clipDirectionErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "CHARACTER_NOT_FOUND",
  "CHARACTER_UNSUPPORTED",
  "CLIP_UNAVAILABLE",
  "CLIP_MISSING",
  "CLIP_UNFINISHED",
  "EDIT_UNREADABLE",
  "CLIP_CHANGED",
  "CLIP_OUTDATED",
  "CLIP_BEING_MADE",
  "REVIEW_INCOMPLETE",
  "ALREADY_APPROVED",
  "ACTION_CONFLICT",
  "DISK_FULL",
  "WRITE_FAILED",
]);

function resultOf<T extends z.ZodType>(ok: T) {
  return z.union([
    z.strictObject({ Ok: ok }),
    z.strictObject({ Err: clipDirectionErrorSchema }),
  ]);
}
export const characterClipsResultSchema = resultOf(characterClipsSchema);
export type CharacterClipsResult = z.infer<typeof characterClipsResultSchema>;
export const directionClipApprovalResultSchema = resultOf(clipDocumentSchema);
export type DirectionClipApprovalResult = z.infer<
  typeof directionClipApprovalResultSchema
>;
export const directionClipRejectionResultSchema = resultOf(viewRejectionSchema);
export type DirectionClipRejectionResult = z.infer<
  typeof directionClipRejectionResultSchema
>;

/** The native binding returns the PNGs beside the JSON. */
export const nativeClipMatchResultSchema = resultOf(nativeClipMatchSchema);
export type ClipMatchResult = z.infer<
  ReturnType<typeof resultOf<typeof clipMatchSchema>>
>;
export const savedClipMatchResultSchema = resultOf(savedClipMatchSchema);
export type SavedClipMatchResult = z.infer<typeof savedClipMatchResultSchema>;

export const directionClipsContract = {
  clips: oc
    .errors(clipDirectionErrors)
    .input(characterViewsInputSchema)
    .output(characterClipsSchema),
  /** Returns the approved clip. A redraw becomes the next Revision of the
   * direction's Asset and drops that Asset's unapproved edit. */
  approveClip: oc
    .errors(clipDirectionErrors)
    .input(approveDirectionClipInputSchema)
    .output(clipDocumentSchema),
  rejectClip: oc
    .errors(clipDirectionErrors)
    .input(rejectDirectionClipInputSchema)
    .output(viewRejectionSchema),
  /** Shows the direction's clip in the colors of the approved directions of
   * its action. Saves nothing. */
  previewMatch: oc
    .errors(clipDirectionErrors)
    .input(clipMatchInputSchema)
    .output(clipMatchSchema),
  /** Saves the previewed clip as a new one to review. */
  saveMatch: oc
    .errors(clipDirectionErrors)
    .input(saveClipMatchInputSchema)
    .output(savedClipMatchSchema),
};
