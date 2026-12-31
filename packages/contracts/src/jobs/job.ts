import { oc } from "@orpc/contract";
import { z } from "zod";

import {
  clipPreviewInputSchema,
  clipPreviewSchema,
  clipReviewEditInputSchema,
  motionClipOptions,
  motionSchema,
  motionSettings,
} from "../animations/clip";
import { resultMetadataSchema } from "../assets/candidate";
import {
  VIEW_SIZE_MAX,
  VIEW_SIZE_MIN,
  viewIntentSchema,
} from "../characters/view-intent";
import { hdTargetSizeSchema } from "../editing/hd-resize";
import { targetSizeSchema } from "../editing/pixel-grid";
import { jobReferencesSchema } from "../references/picked";
import { paletteSchema } from "../styles/palette";
import { styleProfileSchema } from "../styles/style-profile";
import { trimUnicodeWhitespace } from "../text";
import {
  TILE_SIZE_MAX,
  TILE_SIZE_MIN,
  tilesetIntentSchema,
  tilesetPrompt,
} from "../tilesets/intent";
import { uiKitIntentSchema } from "../ui-kits/intent";
import { vfxIntentSchema, vfxTargetSizes } from "../vfx/intent";
import { artTypeSchema } from "./art-type";
import { journalSetAsideSchema, journalStatusSchema } from "./journal";
import { usageLimitSchema } from "./usage-limit";

const targetDimension = z.number().int().positive().max(4_294_967_295);
export const generationSettingsSchema = z
  .strictObject({
    artType: artTypeSchema,
    targetSize: z
      .strictObject({ width: targetDimension, height: targetDimension })
      .nullable(),
    grid: z.enum(["auto", "none"]),
    transparentBackground: z.boolean(),
  })
  .refine(
    ({ artType, targetSize, grid }) =>
      artType === "pixelArt" ? targetSize !== null : grid === "none",
    {
      message:
        "Choose a Target Size for pixel art; HD does not use pixel grid correction.",
    }
  );
export type GenerationSettings = z.infer<typeof generationSettingsSchema>;

const newGenerationSettingsSchema = generationSettingsSchema.refine(
  ({ artType, targetSize }) =>
    artType === "pixelArt"
      ? targetSizeSchema.safeParse(targetSize).success
      : targetSize === null || hdTargetSizeSchema.safeParse(targetSize).success,
  {
    message:
      "Enter a Target Size within the selected art type's local preparation limits.",
  }
);

export const PROMPT_MAX_UTF16_UNITS = 8192;

const startJobFields = z.strictObject({
  projectId: z.uuid(),
  requestId: z.uuid(),
  prompt: z
    .string()
    .overwrite(trimUnicodeWhitespace)
    .min(1)
    .refine((value) => value.length <= PROMPT_MAX_UTF16_UNITS),
  candidateCount: z.number().int().min(1).max(4),
  settings: newGenerationSettingsSchema,
  referenceRevisionId: z.uuid().optional(),
  /** Pictures with a purpose each. Replaces `referenceRevisionId`. */
  references: jobReferencesSchema.optional(),
  motion: motionSchema.optional(),
  tileset: tilesetIntentSchema.optional(),
  uiKit: uiKitIntentSchema.optional(),
  vfx: vfxIntentSchema.optional(),
  view: viewIntentSchema.optional(),
  editRevisionId: z.uuid().optional(),
  styleProfileId: z.uuid().optional(),
  paletteId: z.uuid().optional(),
  paletteLock: z.boolean().optional(),
});

const savedJobFields = startJobFields.extend({
  prompt: z.string().min(1),
  settings: generationSettingsSchema.nullable(),
});

function validEditIntent({
  editRevisionId,
  referenceRevisionId,
  candidateCount,
  settings,
}: Omit<z.infer<typeof savedJobFields>, "projectId" | "requestId">) {
  return (
    editRevisionId === undefined ||
    (referenceRevisionId === undefined &&
      candidateCount === 1 &&
      settings !== null)
  );
}

function validReferences({
  references,
  referenceRevisionId,
  editRevisionId,
  motion,
  tileset,
  settings,
}: Omit<z.infer<typeof savedJobFields>, "projectId" | "requestId">) {
  return (
    references === undefined ||
    (referenceRevisionId === undefined &&
      editRevisionId === undefined &&
      motion === undefined &&
      tileset === undefined &&
      settings !== null)
  );
}

const referencesError = {
  message: "Pictures with a purpose can't join another source image.",
};

const editIntentError = {
  message: "AI Edit requires one candidate and one approved source Revision.",
};

function validMotionIntent({
  motion,
  candidateCount,
  referenceRevisionId,
  editRevisionId,
  styleProfileId,
  paletteLock,
  settings,
}: Omit<z.infer<typeof savedJobFields>, "projectId" | "requestId">) {
  return (
    motion === undefined ||
    (candidateCount === 1 &&
      referenceRevisionId !== undefined &&
      editRevisionId === undefined &&
      (styleProfileId === undefined ||
        motionClipOptions(motion)?.reskin !== undefined) &&
      paletteLock !== true &&
      settings?.artType === motionSettings.artType &&
      settings.targetSize?.width === motionSettings.targetSize.width &&
      settings.targetSize.height === motionSettings.targetSize.height &&
      settings.grid === motionSettings.grid &&
      settings.transparentBackground)
  );
}

const motionIntentError = {
  message:
    "Motion requires one approved reference and one transparent 64 × 64 pixel art clip.",
};

function validTilesetIntent({
  tileset,
  prompt,
  candidateCount,
  referenceRevisionId,
  editRevisionId,
  motion,
  settings,
}: Omit<z.infer<typeof savedJobFields>, "projectId" | "requestId">) {
  if (tileset === undefined) {
    return true;
  }
  const size = settings?.targetSize;
  return (
    prompt === tilesetPrompt(tileset.content) &&
    (tileset.replaces === undefined || candidateCount === 1) &&
    referenceRevisionId === undefined &&
    editRevisionId === undefined &&
    motion === undefined &&
    settings?.grid === "none" &&
    settings.transparentBackground === (tileset.content.kind === "platform") &&
    size?.width === size?.height &&
    (size?.width ?? 0) >= TILE_SIZE_MIN &&
    (size?.width ?? 0) <= TILE_SIZE_MAX
  );
}

const tilesetIntentError = {
  message:
    "A tileset needs its own description, one square tile size and no other source image.",
};

function validViewIntent({
  view,
  candidateCount,
  referenceRevisionId,
  paletteLock,
  settings,
  ...request
}: Omit<z.infer<typeof savedJobFields>, "projectId" | "requestId">) {
  if (view === undefined) {
    return true;
  }
  const { editRevisionId, motion, tileset, styleProfileId } = request;
  const { width = 0, height } = settings?.targetSize ?? {};
  return (
    [editRevisionId, motion, tileset, styleProfileId].every(
      (other) => other === undefined
    ) &&
    candidateCount === 1 &&
    referenceRevisionId !== undefined &&
    paletteLock !== true &&
    settings?.artType === "pixelArt" &&
    settings.grid === "none" &&
    settings.transparentBackground &&
    width === height &&
    width >= VIEW_SIZE_MIN &&
    width <= VIEW_SIZE_MAX
  );
}

const viewIntentError = {
  message:
    "A direction view requires one approved character and one square pixel art picture.",
};
function validUiKitIntent({
  uiKit,
  settings,
  referenceRevisionId,
  references,
  motion,
  tileset,
  view,
  editRevisionId,
}: Omit<z.infer<typeof savedJobFields>, "projectId" | "requestId">) {
  if (uiKit === undefined) {
    return true;
  }
  const usesReady = uiKit.piece === "waiting" || uiKit.piece === "unavailable";
  return (
    settings?.transparentBackground === true &&
    [references, motion, tileset, view, editRevisionId].every(
      (other) => other === undefined
    ) &&
    (usesReady
      ? referenceRevisionId !== undefined &&
        referenceRevisionId !== "00000000-0000-0000-0000-000000000000"
      : referenceRevisionId === undefined)
  );
}

const uiKitIntentError = {
  message:
    "UI kit pieces need a transparent background. Waiting and Unavailable need the approved Ready image.",
};

function validVfxIntent({
  vfx,
  settings,
  referenceRevisionId,
  references,
  motion,
  tileset,
  uiKit,
  view,
  editRevisionId,
  styleProfileId,
  paletteId,
  paletteLock,
}: Omit<z.infer<typeof savedJobFields>, "projectId" | "requestId">) {
  if (vfx === undefined) {
    return true;
  }
  const size = settings?.targetSize;
  return (
    [
      referenceRevisionId,
      references,
      motion,
      tileset,
      uiKit,
      view,
      editRevisionId,
      styleProfileId,
      paletteId,
    ].every((other) => other === undefined) &&
    paletteLock !== true &&
    settings?.artType === "pixelArt" &&
    settings.grid === "none" &&
    settings.transparentBackground &&
    size?.width === size?.height &&
    vfxTargetSizes.some((side) => side === size?.width)
  );
}

const vfxIntentError = {
  message:
    "An effect needs one square transparent pixel art size and no other source image, style or palette.",
};

export const startJobDraftSchema = startJobFields
  .omit({ projectId: true, requestId: true })
  .refine(validEditIntent, editIntentError)
  .refine(validReferences, referencesError)
  .refine(validMotionIntent, motionIntentError)
  .refine(validTilesetIntent, tilesetIntentError)
  .refine(validViewIntent, viewIntentError)
  .refine(validUiKitIntent, uiKitIntentError)
  .refine(validVfxIntent, vfxIntentError);
export const startJobInputSchema = startJobFields
  .refine(validEditIntent, editIntentError)
  .refine(validReferences, referencesError)
  .refine(validMotionIntent, motionIntentError)
  .refine(validTilesetIntent, tilesetIntentError)
  .refine(validViewIntent, viewIntentError)
  .refine(validUiKitIntent, uiKitIntentError)
  .refine(validVfxIntent, vfxIntentError);

export const retrySlotInputSchema = z.strictObject({
  projectId: z.uuid(),
  jobId: z.uuid(),
  slotId: z.uuid(),
  attemptId: z.uuid(),
});
export type RetrySlot = z.infer<typeof retrySlotInputSchema>;

const terminalOutcomeSchema = z.enum([
  "completed",
  "failed",
  "referenceLimitExceeded",
  "toolUnavailable",
  "unknown",
  "interrupted",
  "cancelled",
  "timeout",
  "usageLimit",
]);
const attemptSchema = z.strictObject({
  id: z.uuid(),
  threadId: z.string().nullable(),
  turnId: z.string().nullable(),
  toolId: z.string().nullable(),
  candidate: resultMetadataSchema.nullable(),
  terminal: terminalOutcomeSchema.nullable(),
  artifactInvalid: z.boolean(),
  preparation: z
    .enum([
      "pending",
      "locked",
      "processingLimit",
      "cancelled",
      "failed",
      "interrupted",
    ])
    .optional(),
  cleanupReason: z.enum(["cancellation", "timeout"]).nullable(),
  /** Unix time in milliseconds; missing on attempts from older versions. */
  startedAt: z.number().int().positive().optional(),
});
const slotSchema = z.strictObject({
  id: z.uuid(),
  ordinal: z.number().int().positive(),
  status: z.enum([
    "waiting",
    "running",
    "candidateAwaitingTurn",
    "succeeded",
    "candidateTurnIncomplete",
    "preparationFailed",
    "failed",
    "unknown",
    "cancelled",
  ]),
  retryEligible: z.boolean(),
  attempts: z.array(attemptSchema),
});
export const jobSchema = z.strictObject({
  id: z.uuid(),
  request: savedJobFields
    .refine(validEditIntent, editIntentError)
    .refine(validReferences, referencesError)
    .refine(validMotionIntent, motionIntentError)
    .refine(validTilesetIntent, tilesetIntentError)
    .refine(validViewIntent, viewIntentError)
    .refine(validUiKitIntent, uiKitIntentError)
    .refine(validVfxIntent, vfxIntentError),
  artDirection: z
    .strictObject({
      profile: styleProfileSchema.nullable(),
      palette: paletteSchema.nullable(),
      paletteLock: z.boolean(),
    })
    .optional(),
  slots: z.array(slotSchema),
  verifiedCount: z.number().int().nonnegative(),
  succeededCount: z.number().int().nonnegative(),
  canCancel: z.boolean(),
  cancelRequested: z.boolean(),
  /** Unsent slots wait and no queued work will send them. */
  paused: z.boolean(),
  persistenceFailure: z
    .strictObject({
      error: z.enum(["JOURNAL_UNAVAILABLE", "ARTIFACT_UNAVAILABLE"]),
      slotId: z.uuid().nullable(),
      attemptId: z.uuid().nullable(),
      /** The app saves the job by itself once the journal is writable. */
      retrying: z.boolean(),
    })
    .nullable(),
});
export type GenerationJob = z.infer<typeof jobSchema>;
export type StartJob = z.infer<typeof startJobInputSchema>;

export const jobErrors = {
  RETRY_NOT_ELIGIBLE: {
    message: "Only the current eligible terminal attempt can be retried.",
  },
  TILESET_EDIT_UNAVAILABLE: {
    message: "AI edit can't change a tileset. Change it in the Tilesets tab.",
  },
  PROJECT_REQUIRED: { message: "Open a project with write ownership first." },
  INVALID_REQUEST: { message: "Enter a valid generation request." },
  REFERENCE_LIMIT_EXCEEDED: {
    message: "Codex takes fewer images than you picked. Nothing was sent.",
  },
  INPUT_TOO_LARGE: {
    message:
      "The combined prompt, Style Profile and Palette exceed the generation record budget.",
  },
  JOURNAL_UNAVAILABLE: {
    message: "Generation is off because the job journal can't be read.",
  },
  ARTIFACT_UNAVAILABLE: {
    message: "Could not read or save a generation image or its record.",
  },
  CLIP_SHEET_INVALID: {
    message:
      "The sheet could not be split into four complete poses. Look for empty cells, clipped edges or poses touching a cell boundary.",
  },
  CLIP_FRAME_INVALID: {
    message:
      "The replacement needs one complete pose with transparent space on all sides.",
  },
  CLIP_PALETTE_REQUIRED: {
    message: "Choose a project Palette for this approved Revision.",
  },
  USAGE_LIMIT_REACHED: {
    message: "Usage limit reached. Recheck and confirm continuation.",
  },
  RATE_LIMIT_UNAVAILABLE: {
    message: "Could not verify the usage limit. Recheck later.",
  },
  PROVIDER_UNAVAILABLE: {
    message: "Image generation unavailable. Recheck the AI Connection.",
  },
};
export const jobErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "RETRY_NOT_ELIGIBLE",
  "TILESET_EDIT_UNAVAILABLE",
  "INVALID_REQUEST",
  "REFERENCE_LIMIT_EXCEEDED",
  "INPUT_TOO_LARGE",
  "JOURNAL_UNAVAILABLE",
  "ARTIFACT_UNAVAILABLE",
  "CLIP_SHEET_INVALID",
  "CLIP_FRAME_INVALID",
  "CLIP_PALETTE_REQUIRED",
  "PROVIDER_UNAVAILABLE",
  "USAGE_LIMIT_REACHED",
  "RATE_LIMIT_UNAVAILABLE",
]);
export const jobResultSchema = z.union([
  z.strictObject({ Ok: jobSchema }),
  z.strictObject({ Err: jobErrorSchema }),
]);
export const jobListResultSchema = z.union([
  z.strictObject({ Ok: z.array(jobSchema) }),
  z.strictObject({ Err: jobErrorSchema }),
]);

export const usageLimitResultSchema = z.union([
  z.strictObject({ Ok: usageLimitSchema }),
  z.strictObject({ Err: jobErrorSchema }),
]);
export type UsageLimitResult = z.infer<typeof usageLimitResultSchema>;

export const journalStatusResultSchema = z.union([
  z.strictObject({ Ok: journalStatusSchema }),
  z.strictObject({ Err: jobErrorSchema }),
]);
export type JournalStatusResult = z.infer<typeof journalStatusResultSchema>;
export const journalSetAsideResultSchema = z.union([
  z.strictObject({ Ok: journalSetAsideSchema }),
  z.strictObject({ Err: jobErrorSchema }),
]);
export type JournalSetAsideResult = z.infer<typeof journalSetAsideResultSchema>;

export type JobResult = z.infer<typeof jobResultSchema>;
export type JobListResult = z.infer<typeof jobListResultSchema>;

const candidatePreviewInputSchema = z.strictObject({
  projectId: z.uuid(),
  jobId: z.uuid(),
  resultId: z.uuid(),
  original: z.boolean().optional(),
});
export type CandidatePreviewInput = z.infer<typeof candidatePreviewInputSchema>;
const referencePreviewInputSchema = z.strictObject({
  projectId: z.uuid(),
  revisionId: z.uuid(),
});
export type ReferencePreviewInput = z.infer<typeof referencePreviewInputSchema>;
export const cancelJobInputSchema = z.strictObject({
  projectId: z.uuid(),
  jobId: z.uuid(),
});
export type CancelJobInput = z.infer<typeof cancelJobInputSchema>;
export const jobsContract = {
  cancel: oc.errors(jobErrors).input(cancelJobInputSchema).output(jobSchema),
  usageLimit: oc.errors(jobErrors).output(usageLimitSchema),
  recheckUsageLimit: oc.errors(jobErrors).output(usageLimitSchema),
  continueAfterLimit: oc
    .errors(jobErrors)
    .input(z.strictObject({ projectId: z.uuid() }))
    .output(usageLimitSchema),
  preview: oc
    .errors(jobErrors)
    .input(candidatePreviewInputSchema)
    .output(z.string().startsWith("data:image/png;base64,")),
  clipPreview: oc
    .errors(jobErrors)
    .input(clipPreviewInputSchema)
    .output(clipPreviewSchema),
  editClipReview: oc
    .errors(jobErrors)
    .input(clipReviewEditInputSchema)
    .output(clipPreviewSchema),
  referencePreview: oc
    .errors(jobErrors)
    .input(referencePreviewInputSchema)
    .output(z.string().startsWith("data:image/png;base64,")),
  start: oc.errors(jobErrors).input(startJobInputSchema).output(jobSchema),
  retry: oc.errors(jobErrors).input(retrySlotInputSchema).output(jobSchema),
  list: oc
    .errors(jobErrors)
    .input(z.strictObject({ projectId: z.uuid() }))
    .output(z.array(jobSchema)),
  journal: oc
    .errors(jobErrors)
    .input(z.strictObject({ projectId: z.uuid() }))
    .output(journalStatusSchema),
  setJournalAside: oc
    .errors(jobErrors)
    .input(z.strictObject({ projectId: z.uuid() }))
    .output(journalSetAsideSchema),
};
