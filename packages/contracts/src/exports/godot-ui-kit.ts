import { oc } from "@orpc/contract";
import { z } from "zod";

import { resultMetadataSchema } from "../assets/candidate";
import { assetNameSchema } from "../assets/name";
import { uiKitPieceSchema } from "../ui-kits/intent";
import { nineSliceSettingsSchema } from "../ui-kits/nine-slice";
import { godotTargetErrorSchema } from "./godot";
import { godotDeliveryInputSchema } from "./godot-clip";
import {
  deliveryFile,
  deliveryTarget,
  fileBefore,
  fileOnDisk,
  godotFileErrors,
  openFile,
  resPath,
  revisionNumberSchema,
} from "./godot-files";

const positive = z.number().int().positive();
const { sha256 } = resultMetadataSchema.shape;

export const UI_MANIFEST_FORMAT = "gameartcraft-ui-manifest";

/** One picture the manifest lists. The game reads it, so it holds nothing of
 * our own records. */
const manifestPicture = z.strictObject({
  path: resPath,
  width: positive,
  height: positive,
  /** Of the PNG at `path`, as it was delivered. */
  sha256,
});

/** `ui_manifest.json` in the Godot project. Pictures are keyed by their piece,
 * so a piece can't have two records. */
export const uiManifestSchema = z.strictObject({
  format: z.literal(UI_MANIFEST_FORMAT),
  version: z.literal(1),
  name: assetNameSchema,
  pictures: z.partialRecord(uiKitPieceSchema, manifestPicture),
});
export type UiManifest = z.infer<typeof uiManifestSchema>;

const godotUiKitErrorSchema = z.enum([
  ...godotTargetErrorSchema.options,
  "KIT_UNAVAILABLE",
  "FILE_OCCUPIED",
  "FILES_CHANGED",
  "DELIVERY_UNAVAILABLE",
  "DELIVERY_CHANGED",
  "HISTORY_UNREADABLE",
  "DISK_FULL",
  "WRITE_FAILED",
  "READ_BACK_FAILED",
]);
export type GodotUiKitError = z.infer<typeof godotUiKitErrorSchema>;
export const godotUiKitErrors = {
  ...godotFileErrors,
  KIT_UNAVAILABLE: {
    message: "An approved picture of this UI kit can't be read.",
  },
  FILE_OCCUPIED: {
    message:
      "Other files already use this UI kit's names in the delivery folder. Move them, then try again.",
  },
} satisfies Record<GodotUiKitError, { message: string }>;

/** An approved picture as a delivery writes it: the very bytes of its
 * Revision. */
const approvedPicture = z.strictObject({
  assetId: z.uuid(),
  revision: revisionNumberSchema,
  width: positive,
  height: positive,
  sha256,
});
export type GodotUiKitPicture = z.infer<typeof approvedPicture>;

const listedPicture = approvedPicture.extend({
  piece: uiKitPieceSchema,
  resPath,
  /** The delivery that wrote it. */
  deliveryId: z.uuid(),
  /** What the Theme draws it with. Null when the Theme doesn't use it. */
  margins: nineSliceSettingsSchema.nullable(),
});
export type GodotUiKitListedPicture = z.infer<typeof listedPicture>;

export const godotUiKitDeliverySchema = z.strictObject({
  deliveryId: z.uuid(),
  /** `open`: started and neither finished nor put back. */
  status: z.enum(["open", "delivered", "returned"]),
  startedAt: z.iso.datetime(),
  /** When a file was last written, put back or failed. */
  updatedAt: z.iso.datetime(),
  kitId: z.uuid(),
  name: assetNameSchema,
  /** The pieces this delivery renews. The others stay as they were. */
  pieces: z.array(uiKitPieceSchema).min(1),
  /** Everything the manifest lists after this delivery, one for each piece. */
  pictures: z.array(listedPicture).min(1),
  /** The delivery that was on disk before this one. */
  replaces: z.uuid().nullable(),
  /** The kit's own folder. */
  resFolder: resPath,
  /** Written in this order: one picture for each of `pieces`, then the Theme
   * when this delivery changes it, then the manifest. The `piece` of the Theme
   * and of the manifest is null; the Theme's name ends in `.tres`. */
  files: z
    .array(deliveryFile.extend({ piece: uiKitPieceSchema.nullable() }))
    .min(2),
  /** Why the last step didn't write its file. */
  failure: godotUiKitErrorSchema.nullable(),
});
export type GodotUiKitDelivery = z.infer<typeof godotUiKitDeliverySchema>;

const pieceView = z.strictObject({
  piece: uiKitPieceSchema,
  name: z.string().endsWith(".png"),
  /** Where it is, or where a delivery puts it. It never changes afterwards. */
  resPath,
  /** The active approved Revision. Null while none is approved. */
  approved: approvedPicture.nullable(),
  /** What the manifest lists for it. Null before its first delivery. */
  delivered: listedPicture.nullable(),
  /** The file at its path, compared with `delivered`. Null before its first
   * delivery. */
  onDisk: fileOnDisk.nullable(),
  /** What a delivery of it finds at its path. */
  before: fileBefore,
  /** What the Theme gets with a delivery of it. Null for a piece that Godot
   * has no place for, and while the approved Revision has no margins. */
  margins: z
    .strictObject({
      settings: nineSliceSettingsSchema,
      /** False while the approved Revision has no saved margins of its own and
       * the Theme keeps the ones it was delivered with. */
      saved: z.boolean(),
    })
    .nullable(),
  /** A delivery of it writes the Theme too, because the Theme on the disk
   * doesn't draw this piece with `margins`. */
  restyles: z.boolean(),
  /** Approved, but the last delivery didn't list the approved picture with
   * these margins, or its path doesn't hold it. */
  due: z.boolean(),
});
export type GodotUiKitPieceView = z.infer<typeof pieceView>;

export const godotUiKitViewSchema = z.strictObject({
  kitId: z.uuid(),
  name: assetNameSchema,
  target: deliveryTarget,
  folder: z.strictObject({
    name: z.string().min(1),
    resPath,
    /** A delivery makes it when it is missing. */
    exists: z.boolean(),
  }),
  manifest: z.strictObject({
    name: z.string().endsWith(".json"),
    resPath,
    /** Compared with the last delivery. Null before the first one. */
    onDisk: fileOnDisk.nullable(),
    before: fileBefore,
    /** The file as it is on disk now. Null when it is missing or can't be
     * read as text. */
    text: z.string().nullable(),
  }),
  /** The `Theme` with the panel, Ready as `normal` and Unavailable as
   * `disabled`. */
  theme: z.strictObject({
    name: z.string().endsWith(".tres"),
    resPath,
    /** Whether it still draws every delivered piece as it was delivered. Null
     * while no delivery put a piece in it. Additions made in Godot don't
     * count. */
    onDisk: fileOnDisk.nullable(),
    /** What a delivery that writes it finds. `edited` also when it only holds
     * additions, which the delivery replaces. */
    before: fileBefore,
  }),
  /** Every planned, approved or delivered piece once, in the order panel,
   * frame, ready, waiting, unavailable, other. */
  pieces: z.array(pieceView).min(1),
  /** Stands for the files as they were found and for the approved Revisions. A
   * start sends it back. */
  seen: z.string().min(1),
  disk: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("new") }),
    /** Every listed picture, the Theme and the manifest are as they were
     * delivered. */
    z.strictObject({ kind: z.literal("delivered"), deliveryId: z.uuid() }),
    /** At least one of them was edited or is gone; `onDisk` tells which. */
    z.strictObject({ kind: z.literal("edited"), deliveryId: z.uuid() }),
    /** An `open` delivery holds the path. */
    z.strictObject({
      kind: z.literal("open"),
      deliveryId: z.uuid(),
      /** In the order they are written. */
      files: z.array(
        z.strictObject({ name: z.string().min(1), now: openFile })
      ),
    }),
  ]),
  /** Every delivery to this folder, newest first. */
  deliveries: z.array(godotUiKitDeliverySchema),
});
export type GodotUiKitView = z.infer<typeof godotUiKitViewSchema>;

export const godotUiKitInputSchema = z.strictObject({
  projectId: z.uuid(),
  kitId: z.uuid(),
});
export type GodotUiKitInput = z.infer<typeof godotUiKitInputSchema>;

export const startGodotUiKitInputSchema = godotUiKitInputSchema.extend({
  /** The pieces to write. Each one needs an approved Revision. */
  pieces: z
    .array(uiKitPieceSchema)
    .min(1)
    .refine((pieces) => new Set(pieces).size === pieces.length),
  /** The last delivery the user saw in this folder; null for a first one. */
  replaces: z.uuid().nullable(),
  /** `seen` of the view the user decided on. */
  seen: z.string().min(1),
});
export type StartGodotUiKitInput = z.infer<typeof startGodotUiKitInputSchema>;

/** Main asks for the path itself, so the renderer never names one. */
export const godotUiKitFileInputSchema = godotUiKitInputSchema.extend({
  piece: uiKitPieceSchema,
});
export type GodotUiKitFileInput = z.infer<typeof godotUiKitFileInputSchema>;
export const godotUiKitPictureRequestSchema = z.strictObject({
  type: z.literal("godot:ui-kit-picture"),
  input: godotUiKitFileInputSchema,
});

const err = z.strictObject({ Err: godotUiKitErrorSchema });
/** Null when the file at the path isn't the delivered one. */
export const godotUiKitPicturePathResultSchema = z.union([
  z.strictObject({ Ok: z.string().min(1).nullable() }),
  err,
]);
export const godotUiKitResultSchema = z.union([
  z.strictObject({ Ok: godotUiKitViewSchema }),
  err,
]);
export const godotUiKitDeliveryResultSchema = z.union([
  z.strictObject({ Ok: godotUiKitDeliverySchema }),
  err,
]);
export type GodotUiKitResult = z.infer<typeof godotUiKitResultSchema>;
export type GodotUiKitDeliveryResult = z.infer<
  typeof godotUiKitDeliveryResultSchema
>;

/** The approved pictures of a UI kit, the Theme that draws them and the
 * manifest that names their files.
 * The steps work like the ones of a clip. */
export const godotUiKitContract = {
  godotUiKit: oc
    .errors(godotUiKitErrors)
    .input(godotUiKitInputSchema)
    .output(godotUiKitViewSchema),
  /** Records the delivery and keeps the files it replaces. Writes nothing to
   * the Godot project yet. */
  startGodotUiKit: oc
    .errors(godotUiKitErrors)
    .input(startGodotUiKitInputSchema)
    .output(godotUiKitDeliverySchema),
  /** Writes the next waiting file and reads it back. A failed write still
   * returns the delivery, marked with its `failure`. */
  advanceGodotUiKit: oc
    .errors(godotUiKitErrors)
    .input(godotDeliveryInputSchema)
    .output(godotUiKitDeliverySchema),
  /** Ends an `open` delivery and puts its files back. */
  returnGodotUiKit: oc
    .errors(godotUiKitErrors)
    .input(godotDeliveryInputSchema)
    .output(godotUiKitDeliverySchema),
};
