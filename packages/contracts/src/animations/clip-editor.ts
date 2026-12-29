import { oc } from "@orpc/contract";
import { z } from "zod";

import { viewIntentSchema } from "../characters/view-intent";
import {
  colorVariantMaskSchema,
  colorVariantRgbSchema,
  materialVariationSchema,
} from "../editing/color-variant";

/** A generated clip before its first approval, or an approved clip Asset. */
const clipTargetSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("candidate"),
    jobId: z.uuid(),
    resultId: z.uuid(),
  }),
  z.strictObject({ kind: z.literal("asset"), assetId: z.uuid() }),
]);
export type ClipTarget = z.infer<typeof clipTargetSchema>;

const frameId = z.number().int().min(1);
/** How far a pivot, root offset or ground line can lie from the origin. */
export const clipPixelLimit = 256;
const pixel = z.number().int().min(-clipPixelLimit).max(clipPixelLimit);
const point = z.strictObject({ x: pixel, y: pixel });
/** The longest time one frame can stay on screen. */
export const clipFrameLongestMs = 60_000;
const milliseconds = z.number().int().min(1).max(clipFrameLongestMs);
const loopNote = z.enum(["intended", "stutter"]);
export type ClipLoopNote = z.infer<typeof loopNote>;

const frame = z.strictObject({
  /** F1, F2… Stays with the frame when it moves. */
  id: frameId,
  /** SHA-256 of the frame's PNG. */
  picture: z.string().length(64),
  durationMs: milliseconds,
  hidden: z.boolean(),
  /** The point of the picture that stands on the clip's root, in picture px. */
  pivot: point,
  /** The height above the ground line this frame is meant to have. */
  rootOffset: pixel,
  /** Measured distance from the lowest opaque row to the ground line. */
  feet: z.number().int(),
  /** Middle column of the lowest foot, in picture px. */
  feetX: z.number().int(),
  /** Where the picture's top left corner lands on the clip canvas. */
  position: z.strictObject({ x: z.number().int(), y: z.number().int() }),
  /** Where opaque pixels touch the edge of the picture or of the canvas, in
   * clip canvas px. */
  edge: z
    .strictObject({
      side: z.enum(["right", "left", "top", "bottom"]),
      /** The column or row the edge lies on. */
      at: z.number().int(),
      /** The touching span along the edge. */
      from: z.number().int(),
      to: z.number().int(),
    })
    .nullable(),
});
export type ClipFrame = z.infer<typeof frame>;

const loopMeasure = z.strictObject({
  last: frameId,
  first: frameId,
  /** How far the body moves from the last frame to the first. */
  shiftX: z.number().int(),
  shiftY: z.number().int(),
  shift: z.number().int().min(0),
  /** The longer of the two frames that meet at the loop point. */
  heldFrame: frameId,
  heldMs: milliseconds,
  neighbourMs: milliseconds,
  jump: z.boolean(),
  hold: z.boolean(),
});
export type ClipLoopMeasure = z.infer<typeof loopMeasure>;

const revision = z.strictObject({
  revisionId: z.uuid(),
  number: z.number().int().min(1),
});

const track = z.strictObject({
  /** The Revision this track was read from; null for unapproved frames. */
  revision: revision.nullable(),
  plays: z.enum(["loop", "once"]),
  /** Every frame in clip order, hidden ones included. */
  frames: z.array(frame).min(1),
  groundY: pixel,
  /** The ground line and the pivot column on the clip canvas. */
  root: z.strictObject({ x: z.number().int(), y: z.number().int() }),
  canvas: z.strictObject({
    width: z.number().int().min(1),
    height: z.number().int().min(1),
  }),
  /** Length of one loop without hidden frames. */
  lengthMs: z.number().int().min(1),
  /** Null while fewer than two frames play. */
  loop: loopMeasure.nullable(),
});
export type ClipTrack = z.infer<typeof track>;

const change = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("duration"),
    frame: frameId,
    from: milliseconds,
    to: milliseconds,
  }),
  z.strictObject({ type: z.literal("hidden"), frame: frameId }),
  z.strictObject({ type: z.literal("shown"), frame: frameId }),
  z.strictObject({ type: z.literal("deleted"), frame: frameId }),
  z.strictObject({ type: z.literal("repeated"), frame: frameId, of: frameId }),
  z.strictObject({
    type: z.literal("moved"),
    frame: frameId,
    /** The frame it now follows; null when it plays first. */
    after: frameId.nullable(),
  }),
  z.strictObject({
    type: z.literal("pivot"),
    frame: frameId,
    from: point,
    to: point,
  }),
  z.strictObject({
    type: z.literal("height"),
    frame: frameId,
    from: z.number().int(),
    to: z.number().int(),
    /** The user keeps this frame off the ground on purpose. */
    inAir: z.boolean(),
  }),
  z.strictObject({ type: z.literal("picture"), frame: frameId }),
  z.strictObject({ type: z.literal("ground"), from: pixel, to: pixel }),
  z.strictObject({
    type: z.literal("plays"),
    to: z.enum(["loop", "once"]),
  }),
]);
export type ClipChange = z.infer<typeof change>;

const writeFailure = z.enum(["DISK_FULL", "WRITE_FAILED"]);

/** The place of a clip among the directions of one character's action. */
const clipDirectionSchema = z.strictObject({
  /** "Walk". Stays the same when the clip is renamed. */
  action: z.string().min(1).max(80),
  view: viewIntentSchema,
});
export type ClipDirection = z.infer<typeof clipDirectionSchema>;

export const clipDocumentSchema = z.strictObject({
  target: clipTargetSchema,
  name: z.string().min(1),
  /** The generated clip the frames came from. */
  origin: z.strictObject({
    jobId: z.uuid(),
    resultId: z.uuid(),
    referenceRevisionId: z.uuid(),
  }),
  /** Only a clip drawn for one direction of a character. */
  direction: clipDirectionSchema.optional(),
  /** Side of the square frame pictures. */
  pictureSize: z.number().int().min(1),
  /** Goes up with every edit; approval names the version the user reviewed. */
  version: z.number().int().min(0),
  /** The active Revision, or the clip as it was generated. */
  base: track,
  /** The Revision before the active one. */
  previous: track.nullable(),
  edit: track,
  changes: z.array(change),
  /** Set while the last write failed. The edit lives only in memory then. */
  unsaved: z
    .strictObject({
      reason: writeFailure,
      /** What closing the project now would lose. */
      changes: z.array(change),
      /** What the last written edit holds, measured from the base. */
      saved: z.array(change),
    })
    .nullable(),
  /** The saved edit is damaged or newer. The clip is read-only and its file
   * stays as it is. */
  editUnreadable: z.boolean(),
  canUndo: z.boolean(),
  canRedo: z.boolean(),
  /** The user's judgement of the loop point, until the loop point changes. */
  loopNote: loopNote.nullable(),
});
export type ClipDocument = z.infer<typeof clipDocumentSchema>;

const clipPicturesSchema = z.record(
  z.string().length(64),
  z.string().startsWith("data:image/png;base64,")
);

const openedClipSchema = z.strictObject({
  document: clipDocumentSchema,
  /** One PNG for every picture named by the document's tracks. */
  pictures: clipPicturesSchema,
});
export type OpenedClip = z.infer<typeof openedClipSchema>;

/** The native binding returns the PNGs in this order, beside the JSON. */
const nativeOpenedClipSchema = z.strictObject({
  document: clipDocumentSchema,
  pictures: z.array(z.string().length(64)),
});

const clipActionSchema = z.discriminatedUnion("type", [
  /** `to` is the frame's index in the clip order after the move. */
  z.strictObject({
    type: z.literal("move"),
    frame: frameId,
    to: z.number().int().min(0),
  }),
  z.strictObject({
    type: z.literal("setDuration"),
    frame: frameId,
    durationMs: milliseconds,
  }),
  z.strictObject({
    type: z.literal("setHidden"),
    frame: frameId,
    hidden: z.boolean(),
  }),
  z.strictObject({ type: z.literal("delete"), frame: frameId }),
  /** Plays the same picture again at the end of the clip. */
  z.strictObject({ type: z.literal("repeat"), frame: frameId }),
  z.strictObject({ type: z.literal("setPivot"), frame: frameId, pivot: point }),
  z.strictObject({ type: z.literal("pivotToAll"), frame: frameId }),
  /** Puts the feet this many px above the ground line. */
  z.strictObject({
    type: z.literal("setRootOffset"),
    frame: frameId,
    rootOffset: pixel,
  }),
  z.strictObject({ type: z.literal("setGround"), y: pixel }),
  z.strictObject({ type: z.literal("resetFrame"), frame: frameId }),
  z.strictObject({
    type: z.literal("setPlays"),
    plays: z.enum(["loop", "once"]),
  }),
  z.strictObject({
    type: z.literal("setLoopNote"),
    note: loopNote.nullable(),
  }),
  z.strictObject({ type: z.literal("undo") }),
  z.strictObject({ type: z.literal("redo") }),
  /** Back to the base. Undo brings the edit back. */
  z.strictObject({ type: z.literal("discard") }),
  /** Writes an edit that is still only in memory. */
  z.strictObject({ type: z.literal("save") }),
  /** Forgets an edit that is still only in memory. */
  z.strictObject({ type: z.literal("dropUnsaved") }),
]);
export type ClipAction = z.infer<typeof clipActionSchema>;

const listClipsInputSchema = z.strictObject({ projectId: z.uuid() });
export const openClipInputSchema = z.strictObject({
  projectId: z.uuid(),
  target: clipTargetSchema,
});
export type OpenClipInput = z.infer<typeof openClipInputSchema>;

export const editClipInputSchema = openClipInputSchema.extend({
  action: clipActionSchema,
});
export type EditClipInput = z.infer<typeof editClipInputSchema>;

export const approveClipInputSchema = openClipInputSchema.extend({
  version: z.number().int().min(0),
  as: z.discriminatedUnion("kind", [
    /** The next Revision of an approved clip. */
    z.strictObject({ kind: z.literal("revision") }),
    /** A new Asset: the first approval, or one apart from this clip. */
    z.strictObject({
      kind: z.literal("asset"),
      name: z.string().trim().min(1).max(80),
    }),
  ]),
  /** The same ID returns the Revision an earlier attempt already saved. */
  operationId: z.uuid(),
});
export type ApproveClipInput = z.infer<typeof approveClipInputSchema>;

export const clipAssetSchema = z.strictObject({
  assetId: z.uuid(),
  name: z.string().min(1),
  origin: clipDocumentSchema.shape.origin,
  direction: clipDirectionSchema.optional(),
  /** Approved apart from the clip it was edited from. */
  separate: z.boolean(),
  active: z.strictObject({
    revisionId: z.uuid(),
    number: z.number().int().min(1),
    /** Visible frames only. */
    frames: z.number().int().min(1),
    lengthMs: z.number().int().min(1),
  }),
  edited: z.boolean(),
  editUnreadable: z.boolean(),
});
export type ClipAsset = z.infer<typeof clipAssetSchema>;

const clipListSchema = z.strictObject({
  clips: z.array(clipAssetSchema),
  /** Clip Assets left out because a saved Revision could not be read. */
  damaged: z.number().int().min(0),
});
export type ClipList = z.infer<typeof clipListSchema>;

export const spriteSheetInputSchema = z.strictObject({
  projectId: z.uuid(),
  assetId: z.uuid(),
  /** The approved Revision to pack; null for the active one. */
  revisionId: z.uuid().nullable(),
});
export type SpriteSheetInput = z.infer<typeof spriteSheetInputSchema>;

const nativeSpriteSheetSchema = z.strictObject({
  assetId: z.uuid(),
  /** The clip's name. */
  name: z.string().min(1),
  /** The approved character Revision the clip is drawn from. */
  referenceRevisionId: z.uuid(),
  /** Every Revision of the clip, oldest first. The last one is active. */
  revisions: z.array(revision).min(1),
  /** The packed Revision. Its canvas is one cell, and its visible frames fill
   * the cells from left to right in one row. */
  track: track.extend({ revision }),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
  /** Distinct colours of the pixels that aren't fully clear. */
  colours: z.number().int().min(0),
  /** Whether every pixel is fully clear or fully solid. */
  hardEdges: z.boolean(),
  file: z.strictObject({
    name: z.string().endsWith(".png"),
    /** Relative to the project folder, with forward slashes. */
    path: z.string().endsWith(".png"),
  }),
  /** Why the file isn't in the project folder; null once it is. */
  failure: writeFailure.nullable(),
});
const spriteSheetSchema = nativeSpriteSheetSchema.extend({
  /** The PNG: the file's own bytes, or the ones that couldn't be written. */
  picture: z.string().startsWith("data:image/png;base64,"),
});
export type SpriteSheet = z.infer<typeof spriteSheetSchema>;

export const clipErrors = {
  PROJECT_REQUIRED: { message: "Open the project first." },
  CLIP_UNAVAILABLE: { message: "This clip can't be read." },
  SHEET_TOO_LARGE: { message: "This sprite sheet is too large to prepare." },
  CLIP_UNFINISHED: { message: "A frame of this clip has no picture yet." },
  EDIT_INVALID: { message: "That change doesn't fit this clip." },
  EDIT_UNREADABLE: {
    message: "The saved edit of this clip can't be read. Its file is kept.",
  },
  EDIT_STALE: { message: "The clip changed since you reviewed it." },
  NOTHING_TO_APPROVE: { message: "Nothing changed since the last approval." },
  NAME_INVALID: { message: "Enter a name with 1 to 80 characters." },
  /** A direction's clip is first approved with `characters.approveClip`. */
  DIRECTION_REVIEW_REQUIRED: {
    message: "Check the direction of this clip first.",
  },
  DISK_FULL: { message: "The disk is full." },
  WRITE_FAILED: { message: "The project folder can't be written." },
};
const clipErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "CLIP_UNAVAILABLE",
  "SHEET_TOO_LARGE",
  "CLIP_UNFINISHED",
  "EDIT_INVALID",
  "EDIT_UNREADABLE",
  "EDIT_STALE",
  "NOTHING_TO_APPROVE",
  "NAME_INVALID",
  "DIRECTION_REVIEW_REQUIRED",
  "DISK_FULL",
  "WRITE_FAILED",
]);
export type ClipError = z.infer<typeof clipErrorSchema>;

const clipErrorResult = z.strictObject({ Err: clipErrorSchema });
export const clipListResultSchema = z.union([
  z.strictObject({ Ok: clipListSchema }),
  clipErrorResult,
]);
export const clipDocumentResultSchema = z.union([
  z.strictObject({ Ok: clipDocumentSchema }),
  clipErrorResult,
]);
export const nativeOpenedClipResultSchema = z.union([
  z.strictObject({ Ok: nativeOpenedClipSchema }),
  clipErrorResult,
]);

/** The native binding returns the PNG beside the JSON. */
export const nativeSpriteSheetResultSchema = z.union([
  z.strictObject({ Ok: nativeSpriteSheetSchema }),
  clipErrorResult,
]);

const clipPaletteTargetSchema = z.strictObject({
  assetId: z.uuid(),
  revisionId: z.uuid(),
});
const materialPaletteSchema = z.strictObject({
  sourceColors: z.array(colorVariantRgbSchema).min(1).max(256),
  materialColors: z.array(colorVariantRgbSchema).min(1).max(256),
  material: materialVariationSchema,
  mask: colorVariantMaskSchema,
});
export const clipPaletteRecipeSchema = z.strictObject({
  sourceRevisionId: z.uuid(),
  algorithmVersion: z.literal(1),
  palette: materialPaletteSchema,
  clips: z.array(clipPaletteTargetSchema).min(1).max(8),
});
export const clipPaletteInputSchema = z.strictObject({
  projectId: z.uuid(),
  clips: clipPaletteRecipeSchema.shape.clips,
  palette: materialPaletteSchema,
});
export const applyClipPaletteInputSchema = z.strictObject({
  operationId: z.uuid(),
  input: clipPaletteInputSchema,
});
const palettePicture = z.strictObject({
  pose: z.number().int().min(0).max(3),
  changedPixels: z.number().int().nonnegative(),
});
const paletteDirection = z.strictObject({
  assetId: z.uuid(),
  revision,
  direction: clipDirectionSchema,
  changedPixels: z.number().int().nonnegative(),
  pictures: z.array(palettePicture),
});
export const nativeClipPalettePreviewResultSchema = z.union([
  z.strictObject({ Ok: z.array(paletteDirection) }),
  clipErrorResult,
]);
const clipPalettePreviewSchema = z.array(
  paletteDirection.extend({
    pictures: z.array(
      palettePicture.extend({
        png: z.string().startsWith("data:image/png;base64,"),
      })
    ),
  })
);
const clipPaletteApplied = z.array(clipPaletteTargetSchema);
export const applyClipPaletteResultSchema = z.union([
  z.strictObject({ Ok: clipPaletteApplied }),
  clipErrorResult,
]);
export type ClipPaletteInput = z.infer<typeof clipPaletteInputSchema>;
export type ApplyClipPaletteInput = z.infer<typeof applyClipPaletteInputSchema>;
export type ClipPalettePreview = z.infer<typeof clipPalettePreviewSchema>;
export type ClipPaletteTarget = z.infer<typeof clipPaletteTargetSchema>;

export const clipsContract = {
  previewPalette: oc
    .errors(clipErrors)
    .input(clipPaletteInputSchema)
    .output(clipPalettePreviewSchema),
  applyPalette: oc
    .errors(clipErrors)
    .input(applyClipPaletteInputSchema)
    .output(clipPaletteApplied),
  list: oc
    .errors(clipErrors)
    .input(listClipsInputSchema)
    .output(clipListSchema),
  open: oc
    .errors(clipErrors)
    .input(openClipInputSchema)
    .output(openedClipSchema),
  /** A failed write still returns the edited document, marked `unsaved`. */
  edit: oc
    .errors(clipErrors)
    .input(editClipInputSchema)
    .output(clipDocumentSchema),
  /** Returns the approved clip; a separate Asset has its own target. */
  approve: oc
    .errors(clipErrors)
    .input(approveClipInputSchema)
    .output(clipDocumentSchema),
  /** Packs an approved Revision and writes the PNG to the project folder. A
   * failed write still returns the sheet, marked with its `failure`. */
  spriteSheet: oc
    .errors(clipErrors)
    .input(spriteSheetInputSchema)
    .output(spriteSheetSchema),
};
