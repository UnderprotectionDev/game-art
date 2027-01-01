import { oc } from "@orpc/contract";
import { z } from "zod";

import { clipFrameLongestMs } from "../animations/clip-editor";
import { godotTargetErrorSchema } from "./godot";
import {
  checkResult,
  deliveryFile,
  deliveryTarget,
  fileBefore,
  fileOnDisk,
  godotCheck,
  godotFileErrors,
  namingScenes,
  openFile,
  resPath,
  revisionNumberSchema,
} from "./godot-files";

const frameId = z.number().int().min(1);
const pixels = z.number().int().min(1);

export const timedFrame = z.strictObject({
  id: frameId,
  durationMs: z.number().int().min(1).max(clipFrameLongestMs),
});
export type GodotClipFrame = z.infer<typeof timedFrame>;

/** What one delivery puts into its picture and its SpriteFrames. */
export const godotClipContent = z.strictObject({
  revision: revisionNumberSchema,
  /** The name to play in Godot. */
  animation: z.string().min(1),
  plays: z.enum(["loop", "once"]),
  /** Visible frames in play order, one cell each from left to right. */
  frames: z.array(timedFrame).min(1),
  /** Frames the clip hides. They're in neither file. */
  hidden: z.array(frameId),
  /** One cell of the picture. */
  cell: z.strictObject({ width: pixels, height: pixels }),
  /** The point on the foot line that stays put, in cell px. */
  pivot: z.strictObject({ x: z.number().int(), y: z.number().int() }),
  /** Whether every pixel is fully clear or fully solid. */
  hardEdges: z.boolean(),
});
export type GodotClipContent = z.infer<typeof godotClipContent>;

export const godotClipCheckPoints = [
  "import",
  "order",
  "timing",
  "footLine",
  "trimmedEdges",
] as const;
export type GodotClipCheckPoint = (typeof godotClipCheckPoints)[number];

export type GodotClipCheckResult = z.infer<typeof checkResult>;
export const checkResults = z.strictObject({
  import: checkResult,
  order: checkResult,
  timing: checkResult,
  footLine: checkResult,
  trimmedEdges: checkResult,
} satisfies Record<GodotClipCheckPoint, typeof checkResult>);
export type GodotClipCheckResults = z.infer<typeof checkResults>;

export const godotClipErrorSchema = z.enum([
  ...godotTargetErrorSchema.options,
  "CLIP_UNAVAILABLE",
  "SHEET_TOO_LARGE",
  "FILE_OCCUPIED",
  "FILES_CHANGED",
  "DELIVERY_UNAVAILABLE",
  "DELIVERY_CHANGED",
  "HISTORY_UNREADABLE",
  "DISK_FULL",
  "WRITE_FAILED",
  "READ_BACK_FAILED",
]);
export type GodotClipError = z.infer<typeof godotClipErrorSchema>;
export const godotClipErrors = {
  ...godotFileErrors,
  CLIP_UNAVAILABLE: { message: "This clip can't be read." },
  SHEET_TOO_LARGE: { message: "This sprite sheet is too large to prepare." },
  FILE_OCCUPIED: {
    message:
      "Other files already use this clip's names in the delivery folder. Move them, or rename the clip in the Library.",
  },
} satisfies Record<GodotClipError, { message: string }>;

export type GodotClipDeliveryFile = z.infer<typeof deliveryFile>;

export const godotClipDeliverySchema = z.strictObject({
  deliveryId: z.uuid(),
  /** `open`: started and neither finished nor put back. A delivery that
   * nobody is advancing any more is an unfinished one. */
  status: z.enum(["open", "delivered", "returned"]),
  startedAt: z.iso.datetime(),
  /** When a file was last written, put back or failed. */
  updatedAt: z.iso.datetime(),
  clip: godotClipContent,
  /** Whose durations the SpriteFrames holds: the clip's, or the ones that
   * were edited in Godot. */
  timing: z.enum(["clip", "godot"]),
  /** The delivery that was on disk before this one. */
  replaces: z.uuid().nullable(),
  resFolder: resPath,
  /** Written in this order. */
  picture: deliveryFile,
  animation: deliveryFile,
  /** Why the last step didn't write its file. */
  failure: godotClipErrorSchema.nullable(),
  check: godotCheck(checkResults).nullable(),
});
export type GodotClipDelivery = z.infer<typeof godotClipDeliverySchema>;

export type GodotClipFileOnDisk = z.infer<typeof fileOnDisk>;

export type GodotClipOpenFile = z.infer<typeof openFile>;

/** Durations that were edited in Godot and can be kept. */
const godotTiming = z.strictObject({
  /** The delivered frames with the durations on disk. */
  onDisk: z.array(timedFrame).min(1),
  /** The asked Revision's frames with the edited durations kept. */
  kept: z.array(timedFrame).min(1),
  /** Whether keeping them still changes the SpriteFrames. */
  keptChanges: z.boolean(),
});

export const godotClipViewSchema = z.strictObject({
  assetId: z.uuid(),
  name: z.string().min(1),
  target: deliveryTarget,
  /** `before` compares the disk with the clip's own durations. */
  picture: z.strictObject({
    name: z.string().endsWith(".png"),
    resPath,
    before: fileBefore,
  }),
  animation: z.strictObject({
    name: z.string().endsWith(".tres"),
    resPath,
    before: fileBefore,
  }),
  /** Stands for what was at both paths. A start sends it back. */
  seen: z.string().min(1),
  /** What a delivery of the asked Revision writes. */
  clip: godotClipContent,
  disk: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("new") }),
    /** The files are the ones of the last delivery. */
    z.strictObject({
      kind: z.literal("delivered"),
      deliveryId: z.uuid(),
      /** Set when they hold kept timing that the asked Revision would lose. */
      timing: godotTiming.nullable(),
    }),
    /** At least one file isn't the one the last delivery wrote. */
    z.strictObject({
      kind: z.literal("edited"),
      deliveryId: z.uuid(),
      picture: fileOnDisk,
      animation: fileOnDisk,
      /** Set when the SpriteFrames differs in its durations only. */
      timing: godotTiming.nullable(),
    }),
    /** An `open` delivery holds the path. */
    z.strictObject({
      kind: z.literal("open"),
      deliveryId: z.uuid(),
      picture: openFile,
      animation: openFile,
    }),
  ]),
  /** Every delivery to this path, newest first. While nothing is delivered,
   * the ones that were put back. */
  deliveries: z.array(godotClipDeliverySchema),
  /** Text scenes that name the SpriteFrames. */
  scenes: namingScenes,
});
export type GodotClipView = z.infer<typeof godotClipViewSchema>;

export const godotClipInputSchema = z.strictObject({
  projectId: z.uuid(),
  assetId: z.uuid(),
  revisionId: z.uuid(),
});
export type GodotClipInput = z.infer<typeof godotClipInputSchema>;

export const startGodotClipInputSchema = godotClipInputSchema.extend({
  /** The last delivery the user saw at this path; null for a first one. */
  replaces: z.uuid().nullable(),
  /** `seen` of the view the user decided on. */
  seen: z.string().min(1),
  timing: z.enum(["clip", "godot"]),
});
export type StartGodotClipInput = z.infer<typeof startGodotClipInputSchema>;

export const godotDeliveryInputSchema = z.strictObject({
  projectId: z.uuid(),
  deliveryId: z.uuid(),
});
export type GodotDeliveryInput = z.infer<typeof godotDeliveryInputSchema>;

export const recordGodotCheckInputSchema = godotDeliveryInputSchema.extend({
  results: checkResults,
});
export type RecordGodotCheckInput = z.infer<typeof recordGodotCheckInputSchema>;

const clipErrorResult = z.strictObject({ Err: godotClipErrorSchema });
export const godotClipResultSchema = z.union([
  z.strictObject({ Ok: godotClipViewSchema }),
  clipErrorResult,
]);
export const godotClipDeliveryResultSchema = z.union([
  z.strictObject({ Ok: godotClipDeliverySchema }),
  clipErrorResult,
]);

/** Main asks the worker for the file to show; the renderer never sees it. */
export const godotDeliveryPathRequestSchema = z.strictObject({
  type: z.literal("godot:delivery-path"),
  input: godotDeliveryInputSchema,
});
export const godotDeliveryPathResultSchema = z.union([
  z.strictObject({ Ok: z.string().min(1).nullable() }),
  clipErrorResult,
]);
export type GodotClipResult = z.infer<typeof godotClipResultSchema>;
export type GodotClipDeliveryResult = z.infer<
  typeof godotClipDeliveryResultSchema
>;

export const godotClipContract = {
  /** What is at the clip's Godot path, and what a delivery would write. */
  godotClip: oc
    .errors(godotClipErrors)
    .input(godotClipInputSchema)
    .output(godotClipViewSchema),
  /** Records the delivery and keeps the files it replaces. Writes nothing to
   * the Godot project yet. */
  startGodotClip: oc
    .errors(godotClipErrors)
    .input(startGodotClipInputSchema)
    .output(godotClipDeliverySchema),
  /** Writes the next waiting file and reads it back. A failed write still
   * returns the delivery, marked with its `failure`. */
  advanceGodotClip: oc
    .errors(godotClipErrors)
    .input(godotDeliveryInputSchema)
    .output(godotClipDeliverySchema),
  /** Ends an `open` delivery. Its files are put back as they were before,
   * except the ones someone else changed. */
  returnGodotClip: oc
    .errors(godotClipErrors)
    .input(godotDeliveryInputSchema)
    .output(godotClipDeliverySchema),
  recordGodotCheck: oc
    .errors(godotClipErrors)
    .input(recordGodotCheckInputSchema)
    .output(godotClipDeliverySchema),
};
