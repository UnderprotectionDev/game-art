import { oc } from "@orpc/contract";
import { z } from "zod";

import { resultMetadataSchema } from "../assets/candidate";
import {
  platformSetSchema,
  TILE_SIZE_MAX,
  TILE_SIZE_MIN,
} from "../tilesets/intent";
import { terrainOriginSchema } from "../tilesets/tileset";
import { godotTargetErrorSchema } from "./godot";
import { godotDeliveryInputSchema } from "./godot-clip";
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

const positive = z.number().int().positive();
const tileSize = z.number().int().min(TILE_SIZE_MIN).max(TILE_SIZE_MAX);

/** Column and row of a tile in the atlas, from 0. The TileSet knows a tile by
 * this place, and so does every painted cell. */
const atlasPlace = z.strictObject({
  x: z.number().int().nonnegative(),
  y: z.number().int().nonnegative(),
});
export type GodotAtlasPlace = z.infer<typeof atlasPlace>;

/** A terrain as Godot's terrain brush lists it. */
const terrain = z.strictObject({
  name: z.string().min(1),
  color: z.string().regex(/^#[\da-f]{6}$/u),
});

/** What one delivery puts into its picture and its TileSet. */
const godotTilesetContent = z.strictObject({
  revision: revisionNumberSchema,
  tileSize,
  /** Cells of the delivered picture. Its places never move: tile n is cell
   * n - 1, and the extra pictures always follow tile 47, so adding thin pieces
   * later moves nothing. */
  atlas: z.strictObject({ columns: positive, rows: positive }),
  /** How many cells hold a tile. */
  tiles: positive,
  rules: z.discriminatedUnion("kind", [
    /** Terrain set 0 matches corners: terrain 0 is `lower`, 1 is `upper`. A tile
     * where both meet has alternative tile 1, the same picture for a cell that
     * is painted with `upper`. */
    z.strictObject({
      kind: z.literal("corners"),
      upper: terrain,
      lower: terrain,
    }),
    /** Terrain set 0 matches corners and sides, with terrain 0 only. A side
     * without ground is empty. */
    z.strictObject({
      kind: z.literal("sides"),
      ground: terrain,
      set: platformSetSchema,
      /** Extra pictures of tile 3 and tile 10. Godot picks one at random. */
      extras: z.strictObject({
        flatTop: z.number().int().nonnegative(),
        solid: z.number().int().nonnegative(),
      }),
    }),
  ]),
});
export type GodotTilesetContent = z.infer<typeof godotTilesetContent>;

export const godotTilesetCheckPoints = [
  "import",
  "brush",
  "joins",
  "map",
] as const;
export type GodotTilesetCheckPoint = (typeof godotTilesetCheckPoints)[number];
const checkResults = z.strictObject({
  /** The atlas shows up sharp and at its tile size. */
  import: checkResult,
  /** The terrain brush places the right transitions. */
  brush: checkResult,
  /** No visible line where two tiles meet. */
  joins: checkResult,
  /** Cells painted before still show their tiles. */
  map: checkResult,
} satisfies Record<GodotTilesetCheckPoint, typeof checkResult>);
export type GodotTilesetCheckResults = z.infer<typeof checkResults>;

const godotTilesetErrorSchema = z.enum([
  ...godotTargetErrorSchema.options,
  "TILESET_UNAVAILABLE",
  "TILESET_OUT_OF_DATE",
  "TILESET_BREAKS_MAPS",
  "FILE_OCCUPIED",
  "FILES_CHANGED",
  "DELIVERY_UNAVAILABLE",
  "DELIVERY_CHANGED",
  "HISTORY_UNREADABLE",
  "DISK_FULL",
  "WRITE_FAILED",
  "READ_BACK_FAILED",
]);
export type GodotTilesetError = z.infer<typeof godotTilesetErrorSchema>;
export const godotTilesetErrors = {
  ...godotFileErrors,
  TILESET_UNAVAILABLE: { message: "This tileset can't be read." },
  TILESET_OUT_OF_DATE: {
    message: "A source of this atlas changed. Rebuild the atlas first.",
  },
  TILESET_BREAKS_MAPS: {
    message:
      "This atlas has a problem that could change cells you painted, so nothing was written.",
  },
  FILE_OCCUPIED: {
    message:
      "Other files already use this tileset's names in the delivery folder. Move them or rename the tileset.",
  },
} satisfies Record<GodotTilesetError, { message: string }>;

export const godotTilesetDeliverySchema = z.strictObject({
  deliveryId: z.uuid(),
  /** `open`: started and neither finished nor put back. */
  status: z.enum(["open", "delivered", "returned"]),
  startedAt: z.iso.datetime(),
  /** When a file was last written, put back or failed. */
  updatedAt: z.iso.datetime(),
  tileset: godotTilesetContent,
  /** The delivery that was on disk before this one. */
  replaces: z.uuid().nullable(),
  resFolder: resPath,
  /** Written in this order. */
  picture: deliveryFile,
  tileSet: deliveryFile,
  /** Why the last step didn't write its file. */
  failure: godotTilesetErrorSchema.nullable(),
  check: godotCheck(checkResults).nullable(),
});
export type GodotTilesetDelivery = z.infer<typeof godotTilesetDeliverySchema>;

const places = z.array(atlasPlace).min(1);
/** Why this Revision can't be delivered. Any of them could empty or change
 * cells that are already painted. */
const problem = z.discriminatedUnion("kind", [
  /** Tiles of the set without a picture. */
  z.strictObject({ kind: z.literal("empty"), places }),
  /** Tiles the last delivery had and this Revision doesn't. */
  z.strictObject({ kind: z.literal("gone"), places }),
  /** Another tile size than the last delivery. */
  z.strictObject({ kind: z.literal("tileSize"), delivered: tileSize }),
]);
export type GodotTilesetProblem = z.infer<typeof problem>;

export const godotTilesetViewSchema = z.strictObject({
  assetId: z.uuid(),
  name: z.string().min(1),
  target: deliveryTarget,
  /** `before` of the TileSet is `same` as long as it has every tile and rule of
   * ours. What the user added to it in Godot stays. */
  picture: z.strictObject({
    name: z.string().endsWith(".png"),
    resPath,
    before: fileBefore,
  }),
  tileSet: z.strictObject({
    name: z.string().endsWith(".tres"),
    resPath,
    before: fileBefore,
  }),
  /** Stands for what was at both paths. A start sends it back. */
  seen: z.string().min(1),
  /** What a delivery of the asked Revision writes. */
  tileset: godotTilesetContent,
  /** Only on a terrain. A source that is `changed` stops the delivery. */
  origin: terrainOriginSchema.nullable(),
  /** Any of them stops the delivery. */
  problems: z.array(problem),
  disk: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("new") }),
    /** Both files are the ones of the last delivery. */
    z.strictObject({
      kind: z.literal("delivered"),
      deliveryId: z.uuid(),
      /** The TileSet also holds something the user added in Godot. */
      extended: z.boolean(),
    }),
    /** At least one file isn't the one the last delivery wrote. */
    z.strictObject({
      kind: z.literal("edited"),
      deliveryId: z.uuid(),
      picture: fileOnDisk,
      tileSet: fileOnDisk,
    }),
    /** An `open` delivery holds the path. */
    z.strictObject({
      kind: z.literal("open"),
      deliveryId: z.uuid(),
      picture: openFile,
      tileSet: openFile,
    }),
  ]),
  /** Every delivery to this path, newest first. While nothing is delivered,
   * the ones that were put back. */
  deliveries: z.array(godotTilesetDeliverySchema),
  /** Text scenes that name the TileSet. */
  scenes: namingScenes,
});
export type GodotTilesetView = z.infer<typeof godotTilesetViewSchema>;

export const godotTilesetInputSchema = z.strictObject({
  projectId: z.uuid(),
  assetId: z.uuid(),
  revisionId: z.uuid(),
});
export type GodotTilesetInput = z.infer<typeof godotTilesetInputSchema>;
export const startGodotTilesetInputSchema = godotTilesetInputSchema.extend({
  /** The last delivery the user saw at this path; null for a first one. */
  replaces: z.uuid().nullable(),
  /** `seen` of the view the user decided on. */
  seen: z.string().min(1),
});
export type StartGodotTilesetInput = z.infer<
  typeof startGodotTilesetInputSchema
>;
export const recordGodotTilesetCheckInputSchema =
  godotDeliveryInputSchema.extend({ results: checkResults });
export type RecordGodotTilesetCheckInput = z.infer<
  typeof recordGodotTilesetCheckInputSchema
>;

/** The last delivery of a tileset to the saved Godot project, from our records
 * alone. The files may have changed since. */
const sentTilesetSchema = z.strictObject({
  assetId: z.uuid(),
  deliveryId: z.uuid(),
  revision: revisionNumberSchema,
  /** Of the TileSet. */
  resPath,
  deliveredAt: z.iso.datetime(),
});
export type SentTileset = z.infer<typeof sentTilesetSchema>;
export const sentTilesetsInputSchema = z.strictObject({ projectId: z.uuid() });

const pictureSchema = z.strictObject({
  sha256: resultMetadataSchema.shape.sha256,
  width: positive,
  height: positive,
});
const pngPictureSchema = pictureSchema.extend({
  image: z.string().startsWith("data:image/png;base64,"),
});
export type GodotTilesetPicture = z.infer<typeof pngPictureSchema>;

const err = z.strictObject({ Err: godotTilesetErrorSchema });
export const godotTilesetResultSchema = z.union([
  z.strictObject({ Ok: godotTilesetViewSchema }),
  err,
]);
export const godotTilesetDeliveryResultSchema = z.union([
  z.strictObject({ Ok: godotTilesetDeliverySchema }),
  err,
]);
export const sentTilesetsResultSchema = z.union([
  z.strictObject({ Ok: z.array(sentTilesetSchema) }),
  err,
]);
/** The native answer; its picture travels next to it as a buffer. */
export const nativeGodotTilesetPictureResultSchema = z.union([
  z.strictObject({ Ok: pictureSchema }),
  err,
]);
export type GodotTilesetResult = z.infer<typeof godotTilesetResultSchema>;
export type GodotTilesetDeliveryResult = z.infer<
  typeof godotTilesetDeliveryResultSchema
>;
export type SentTilesetsResult = z.infer<typeof sentTilesetsResultSchema>;
export type GodotTilesetPictureResult =
  | { Ok: GodotTilesetPicture }
  | z.infer<typeof err>;

/** A platform set or a terrain. A single texture is not a TileSet. The steps
 * work like the ones of a clip. */
export const godotTilesetContract = {
  godotTileset: oc
    .errors(godotTilesetErrors)
    .input(godotTilesetInputSchema)
    .output(godotTilesetViewSchema),
  /** The very picture a delivery of this Revision writes. */
  godotTilesetPicture: oc
    .errors(godotTilesetErrors)
    .input(godotTilesetInputSchema)
    .output(pngPictureSchema),
  /** Records the delivery and keeps the files it replaces. Writes nothing to
   * the Godot project yet. */
  startGodotTileset: oc
    .errors(godotTilesetErrors)
    .input(startGodotTilesetInputSchema)
    .output(godotTilesetDeliverySchema),
  /** Writes the next waiting file and reads it back. A failed write still
   * returns the delivery, marked with its `failure`. */
  advanceGodotTileset: oc
    .errors(godotTilesetErrors)
    .input(godotDeliveryInputSchema)
    .output(godotTilesetDeliverySchema),
  /** Ends an `open` delivery and puts its files back. */
  returnGodotTileset: oc
    .errors(godotTilesetErrors)
    .input(godotDeliveryInputSchema)
    .output(godotTilesetDeliverySchema),
  recordGodotTilesetCheck: oc
    .errors(godotTilesetErrors)
    .input(recordGodotTilesetCheckInputSchema)
    .output(godotTilesetDeliverySchema),
  /** Empty while no Godot project is saved. */
  sentTilesets: oc
    .errors(godotTilesetErrors)
    .input(sentTilesetsInputSchema)
    .output(z.array(sentTilesetSchema)),
};
