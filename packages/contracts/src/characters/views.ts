import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict, optionalActionId } from "../action-id";
import { approvalSchema } from "../assets/approval";
import { approvedRevisionSchema } from "../projects/project";
import { trimUnicodeWhitespace } from "../text";
import {
  facingSchema,
  VIEW_SIZE_MAX,
  VIEW_SIZE_MIN,
  viewIntentSchema,
  viewPlanSchema,
} from "./view-intent";

export const VIEW_NOTE_MAX_LENGTH = 500;

const size = z.strictObject({
  width: z.number().int().min(VIEW_SIZE_MIN).max(VIEW_SIZE_MAX),
  height: z.number().int().min(VIEW_SIZE_MIN).max(VIEW_SIZE_MAX),
});
const row = z
  .number()
  .int()
  .nonnegative()
  .max(VIEW_SIZE_MAX - 1);
const { sha256 } = approvedRevisionSchema.shape;

export const viewRejectionSchema = z.strictObject({
  reason: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("facing") }),
    z.strictObject({ kind: z.literal("camera") }),
    /** The place of the item in the plan. */
    z.strictObject({
      kind: z.literal("equipment"),
      index: z.number().int().min(0).max(3),
    }),
  ]),
  note: z.string().overwrite(trimUnicodeWhitespace).max(VIEW_NOTE_MAX_LENGTH),
});
export type ViewRejection = z.infer<typeof viewRejectionSchema>;

const characterPaletteSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().min(1),
});

/** The user's own answers; one per item of the plan's equipment, or one for
 * everything the character carries when the plan names no item. */
export const viewAnswersSchema = z.strictObject({
  facing: z.literal(true),
  camera: z.literal(true),
  equipment: z.array(z.literal(true)).max(4),
});

const characterViewSchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("inReview"),
    facing: facingSchema,
    jobId: z.uuid(),
    resultId: z.uuid(),
  }),
  z.strictObject({
    state: z.literal("rejected"),
    facing: facingSchema,
    jobId: z.uuid(),
    resultId: z.uuid(),
    /** What the reason speaks of. */
    plan: viewPlanSchema,
    /** Null when the picture was set aside outside the view review. */
    rejection: viewRejectionSchema.nullable(),
  }),
  z.strictObject({
    state: z.literal("approved"),
    facing: facingSchema,
    /** The active Revision of the view's own Asset. */
    revision: approvedRevisionSchema,
    revisionNumber: z.number().int().positive(),
  }),
]);
export type CharacterView = z.infer<typeof characterViewSchema>;

const characterViewsSchema = z.strictObject({
  characterAssetId: z.uuid(),
  /** The active Revision that gives the look. */
  revision: approvedRevisionSchema,
  revisionNumber: z.number().int().positive(),
  name: z.string().min(1),
  targetSize: size,
  /** The palette the character was locked to; null keeps its own colours. */
  palette: characterPaletteSchema.nullable(),
  /** How many colours a view may use. */
  colors: z.number().int().min(1).max(256),
  groundRow: row,
  /** The camera and equipment of the newest view; null before the first. */
  plan: viewPlanSchema.nullable(),
  /** At most one entry per facing. A facing without a picture is left out. */
  views: z.array(characterViewSchema).max(8),
});
export type CharacterViews = z.infer<typeof characterViewsSchema>;

/** Local measurements of the prepared picture. */
const viewChecksSchema = z.strictObject({
  size,
  /** Colours the prepared picture uses. */
  colors: z.number().int().min(1).max(256),
  /** Pixels whose colour moved to the nearest shared one. */
  recoloredPixels: z.number().int().nonnegative(),
  groundRow: row,
  /** Rows the feet moved to stand on the shared ground row; positive is down. */
  groundShift: z.number().int().min(-VIEW_SIZE_MAX).max(VIEW_SIZE_MAX),
});
export type ViewChecks = z.infer<typeof viewChecksSchema>;

const viewPreviewMetadataSchema = z.strictObject({
  artHeight: z.number().int().min(1).max(VIEW_SIZE_MAX),
  referenceArtHeight: z.number().int().min(1).max(VIEW_SIZE_MAX),
  resultId: z.uuid(),
  jobId: z.uuid(),
  view: viewIntentSchema,
  /** False until the AI turn that drew the picture has ended. */
  completed: z.boolean(),
  /** The prepared picture; an approval names it. */
  sha256,
  checks: viewChecksSchema,
});
const viewPreviewSchema = viewPreviewMetadataSchema.extend({
  png: z.string().startsWith("data:image/png;base64,"),
});
export type ViewPreview = z.infer<typeof viewPreviewSchema>;

export const characterViewsInputSchema = z.strictObject({
  projectId: z.uuid(),
  assetId: z.uuid(),
});
export type CharacterViewsInput = z.infer<typeof characterViewsInputSchema>;

export const viewPreviewInputSchema = z.strictObject({
  projectId: z.uuid(),
  resultId: z.uuid(),
});
export type ViewPreviewInput = z.infer<typeof viewPreviewInputSchema>;

export const approveViewInputSchema = viewPreviewInputSchema.extend({
  actionId: optionalActionId,
  expectedSha256: sha256,
  answers: viewAnswersSchema,
});
export type ApproveViewInput = z.infer<typeof approveViewInputSchema>;

export const rejectViewInputSchema = viewPreviewInputSchema.extend({
  rejection: viewRejectionSchema,
});
export type RejectViewInput = z.infer<typeof rejectViewInputSchema>;

export const viewErrors = {
  PROJECT_REQUIRED: { message: "Open the project first." },
  CHARACTER_NOT_FOUND: {
    message: "This character has no approved image in the project.",
  },
  CHARACTER_UNSUPPORTED: {
    message:
      "Views need an approved square pixel art character from 16 × 16 to 128 × 128 with at most 256 colors.",
  },
  ARTIFACT_UNAVAILABLE: {
    message: "Could not read this view or its record.",
  },
  VIEW_FRAME_INVALID: {
    message:
      "The picture needs one whole character with transparent space on all sides.",
  },
  VIEW_CHANGED: { message: "The view changed. Review it again." },
  VIEW_OUTDATED: {
    message:
      "This view was made for another camera, equipment, size or palette. Set it aside and make it again.",
  },
  VIEW_BEING_MADE: {
    message:
      "This direction is being made again. Wait for the new picture or cancel its job.",
  },
  REVIEW_INCOMPLETE: { message: "Answer every question first." },
  ALREADY_APPROVED: { message: "This direction is already approved." },
  ACTION_CONFLICT: actionConflict,
  WRITE_FAILED: {
    message:
      "Could not save the change. Check storage and folder permissions, then try again.",
  },
};
export const viewErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "CHARACTER_NOT_FOUND",
  "CHARACTER_UNSUPPORTED",
  "ARTIFACT_UNAVAILABLE",
  "VIEW_FRAME_INVALID",
  "VIEW_CHANGED",
  "VIEW_OUTDATED",
  "VIEW_BEING_MADE",
  "REVIEW_INCOMPLETE",
  "ALREADY_APPROVED",
  "ACTION_CONFLICT",
  "WRITE_FAILED",
]);

function resultOf<T extends z.ZodType>(ok: T) {
  return z.union([
    z.strictObject({ Ok: ok }),
    z.strictObject({ Err: viewErrorSchema }),
  ]);
}
export const characterViewsResultSchema = resultOf(characterViewsSchema);
export type CharacterViewsResult = z.infer<typeof characterViewsResultSchema>;
export const viewPreviewMetadataResultSchema = resultOf(
  viewPreviewMetadataSchema
);
export const viewPreviewResultSchema = resultOf(viewPreviewSchema);
export type ViewPreviewResult = z.infer<typeof viewPreviewResultSchema>;
export const viewApprovalResultSchema = resultOf(approvalSchema);
export type ViewApprovalResult = z.infer<typeof viewApprovalResultSchema>;
export const viewRejectionResultSchema = resultOf(viewRejectionSchema);
export type ViewRejectionResult = z.infer<typeof viewRejectionResultSchema>;

export const viewsContract = {
  views: oc
    .errors(viewErrors)
    .input(characterViewsInputSchema)
    .output(characterViewsSchema),
  viewPreview: oc
    .errors(viewErrors)
    .input(viewPreviewInputSchema)
    .output(viewPreviewSchema),
  approveView: oc
    .errors(viewErrors)
    .input(approveViewInputSchema)
    .output(approvalSchema),
  rejectView: oc
    .errors(viewErrors)
    .input(rejectViewInputSchema)
    .output(viewRejectionSchema),
};
