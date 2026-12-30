import { oc } from "@orpc/contract";
import { z } from "zod";

import { facingSchema } from "../characters/view-intent";
import {
  checkResults,
  godotClipContent,
  godotClipErrors,
  godotClipErrorSchema,
  godotDeliveryInputSchema,
  recordGodotCheckInputSchema,
  timedFrame,
} from "./godot-clip";
import {
  deliveryFile,
  deliveryTarget,
  fileBefore,
  fileOnDisk,
  godotCheck,
  namingScenes,
  openFile,
  resPath,
  revisionNumberSchema,
} from "./godot-files";

const { cell, pivot, plays, hidden, hardEdges } = godotClipContent.shape;
/** Whose durations a renewed direction gets: the clip's, or the ones that
 * were edited in Godot. */
const timing = z.enum(["clip", "godot"]);

const setFrame = timedFrame.extend({
  /** How far the root stands above the ground line. */
  rootOffset: z.number().int(),
  /** The earlier frame that shows the same drawing. */
  repeats: timedFrame.shape.id.nullable(),
});
export type GodotClipSetFrame = z.infer<typeof setFrame>;

/** One direction as its picture and the SpriteFrames hold it. */
const directionClip = z.strictObject({
  facing: facingSchema,
  /** `walk_nw`, the name to play in Godot. */
  animation: z.string().min(1),
  assetId: z.uuid(),
  revision: revisionNumberSchema,
  plays,
  /** Visible frames in play order. */
  frames: z.array(setFrame).min(1),
  /** All of `frames` played once. */
  lengthMs: z.number().int().positive(),
  hidden,
  /** The set's cell, or a larger one around the same feet. */
  cell,
  pivot,
  hardEdges,
});
export type GodotDirectionClip = z.infer<typeof directionClip>;

const directionPlan = z.strictObject({
  facing: facingSchema,
  animation: z.string().min(1),
  /** The approved Revision, compared with the delivered one. `missing`: no
   * clip is approved for this direction. */
  change: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("new"), to: revisionNumberSchema }),
    z.strictObject({
      kind: z.literal("changed"),
      from: revisionNumberSchema,
      to: revisionNumberSchema,
    }),
    z.strictObject({
      kind: z.literal("same"),
      revision: revisionNumberSchema,
    }),
    z.strictObject({ kind: z.literal("missing") }),
  ]),
  selected: z.boolean(),
  /** The direction in the Godot project, its picture and its animation.
   * `edited` is more than its timing. `missing` without an `after` was
   * deleted from the SpriteFrames and stays deleted. Null before its first
   * delivery. */
  onDisk: fileOnDisk.nullable(),
  /** Whether Godot plays durations that its Revision doesn't have. */
  timingEdited: z.boolean(),
  /** Whether this delivery would replace an edit beyond timing. It only
   * starts when every such direction is selected. */
  losesEdit: z.boolean(),
  /** As last delivered, with what was edited in Godot where we can read it. */
  before: directionClip.nullable(),
  /** Null when the SpriteFrames won't hold it. */
  after: directionClip.nullable(),
});
export type GodotDirectionPlan = z.infer<typeof directionPlan>;

const action = z.string().min(1).max(80);

const fileFacts = {
  name: deliveryFile.shape.name,
  resPath,
  /** The direction of a picture. Null for the SpriteFrames. */
  facing: facingSchema.nullable(),
  /** What the picture holds after this delivery. Null for the SpriteFrames. */
  picture: z
    .strictObject({
      width: z.number().int().positive(),
      height: z.number().int().positive(),
      /** Cells the animation plays. */
      cells: z.number().int().positive(),
      /** Cells of the picture. A repeated drawing is in it once. */
      poses: z.number().int().positive(),
    })
    .nullable(),
};

/** One file of the set, and what a delivery would do with it. */
const setFile = z.strictObject({
  ...fileFacts,
  /** On disk now. A file that is left alone is `delivered` when it is
   * unchanged since its last delivery, and `nothing` when it is gone. */
  before: fileBefore,
  /** `leftAlone`: never opened for writing. */
  change: z.enum(["new", "changes", "leftAlone"]),
});
export type GodotClipSetFile = z.infer<typeof setFile>;

/** One file that a delivery writes. */
const setDeliveryFile = z.strictObject({
  ...fileFacts,
  before: fileBefore,
  state: deliveryFile.shape.state,
});
export type GodotClipSetDeliveryFile = z.infer<typeof setDeliveryFile>;

export const godotClipSetDeliverySchema = z.strictObject({
  deliveryId: z.uuid(),
  status: z.enum(["open", "delivered", "returned"]),
  startedAt: z.iso.datetime(),
  /** When a file was last written, put back or failed. */
  updatedAt: z.iso.datetime(),
  characterAssetId: z.uuid(),
  action,
  /** The directions this delivery renewed. The others stay as they were. */
  facings: z.array(facingSchema).min(1),
  timing,
  /** The cell and foot point of the first delivery. They never change. */
  cell,
  pivot,
  /** Everything the SpriteFrames holds, clockwise from north. */
  directions: z.array(directionClip).min(1).max(8),
  /** The delivery that was on disk before this one. */
  replaces: z.uuid().nullable(),
  /** The character's folder. */
  resFolder: resPath,
  /** The files it writes: a picture for each of `facings`, and the
   * SpriteFrames, which comes first when it is new. The pictures are always
   * written before it. */
  files: z.array(setDeliveryFile).min(2).max(9),
  /** Why the last step didn't write its file. */
  failure: godotClipErrorSchema.nullable(),
  check: godotCheck(checkResults).nullable(),
});
export type GodotClipSetDelivery = z.infer<typeof godotClipSetDeliverySchema>;

export const godotClipSetViewSchema = z.strictObject({
  characterAssetId: z.uuid(),
  characterName: z.string().min(1),
  action,
  target: deliveryTarget,
  /** The character's own folder inside the target folder. A delivery makes it
   * when it is missing. */
  folder: z.strictObject({
    name: z.string().min(1),
    resPath,
    exists: z.boolean(),
  }),
  /** First the files this delivery writes, then the ones it leaves alone. The
   * SpriteFrames leads when it is new, else it follows the pictures that
   * change. While a delivery is open, `disk` tells where its files stand. */
  files: z.array(setFile).min(2).max(9),
  /** Stands for the files to write as they were found and for the selected
   * Revisions. A start sends it back. */
  seen: z.string().min(1),
  cell,
  pivot,
  /** All eight, clockwise from north. */
  directions: z.array(directionPlan).length(8),
  disk: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("new") }),
    /** The files are the ones of the last delivery. */
    z.strictObject({ kind: z.literal("delivered"), deliveryId: z.uuid() }),
    /** A file of the set is edited or gone. `files` tells which. */
    z.strictObject({ kind: z.literal("edited"), deliveryId: z.uuid() }),
    /** An `open` delivery holds the path. */
    z.strictObject({
      kind: z.literal("open"),
      deliveryId: z.uuid(),
      /** In the order they are written. */
      files: z.array(z.strictObject({ name: z.string(), now: openFile })),
    }),
  ]),
  /** Newest first. */
  deliveries: z.array(godotClipSetDeliverySchema),
  /** Text scenes that name the SpriteFrames. */
  scenes: namingScenes,
});
export type GodotClipSetView = z.infer<typeof godotClipSetViewSchema>;

export const godotClipSetInputSchema = z.strictObject({
  projectId: z.uuid(),
  characterAssetId: z.uuid(),
  /** The name the clips of all directions share, such as "Walk". */
  action,
  /** The directions to deliver. Null for every new or changed one, and every
   * one whose picture is gone, but none that was deleted in Godot. */
  facings: z.array(facingSchema).max(8).nullable(),
  timing,
});
export type GodotClipSetInput = z.infer<typeof godotClipSetInputSchema>;

export const startGodotClipSetInputSchema = godotClipSetInputSchema.extend({
  facings: z.array(facingSchema).min(1).max(8),
  /** The last delivery the user saw at this path; null for a first one. */
  replaces: z.uuid().nullable(),
  /** `seen` of the view the user decided on, asked with these directions. */
  seen: z.string().min(1),
});
export type StartGodotClipSetInput = z.infer<
  typeof startGodotClipSetInputSchema
>;

const errorResult = z.strictObject({ Err: godotClipErrorSchema });
export const godotClipSetResultSchema = z.union([
  z.strictObject({ Ok: godotClipSetViewSchema }),
  errorResult,
]);
export type GodotClipSetResult = z.infer<typeof godotClipSetResultSchema>;
export const godotClipSetDeliveryResultSchema = z.union([
  z.strictObject({ Ok: godotClipSetDeliverySchema }),
  errorResult,
]);
export type GodotClipSetDeliveryResult = z.infer<
  typeof godotClipSetDeliveryResultSchema
>;

/** One action of a character in up to eight directions, as one picture for each
 * and one SpriteFrames, in a folder of the character. The steps are those of a single clip. */
export const godotClipSetContract = {
  godotClipSet: oc
    .errors(godotClipErrors)
    .input(godotClipSetInputSchema)
    .output(godotClipSetViewSchema),
  startGodotClipSet: oc
    .errors(godotClipErrors)
    .input(startGodotClipSetInputSchema)
    .output(godotClipSetDeliverySchema),
  advanceGodotClipSet: oc
    .errors(godotClipErrors)
    .input(godotDeliveryInputSchema)
    .output(godotClipSetDeliverySchema),
  returnGodotClipSet: oc
    .errors(godotClipErrors)
    .input(godotDeliveryInputSchema)
    .output(godotClipSetDeliverySchema),
  recordGodotClipSetCheck: oc
    .errors(godotClipErrors)
    .input(recordGodotCheckInputSchema)
    .output(godotClipSetDeliverySchema),
};
