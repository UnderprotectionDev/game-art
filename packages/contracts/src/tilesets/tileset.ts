import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict, optionalActionId } from "../action-id";
import {
  approvalSchema,
  approvalErrors,
  assetNameSchema,
} from "../assets/approval";
import { resultMetadataSchema } from "../assets/candidate";
import {
  importedSourceInputSchema,
  projectAssetsInputSchema,
} from "../assets/import-png";
import { artTypeSchema } from "../jobs/art-type";
import { approvedRevisionSchema } from "../projects/project";
import {
  TILE_SIZE_MAX,
  TILE_SIZE_MIN,
  platformSetSchema,
  textureRepeatsSchema,
  tilesetContentSchema,
} from "./intent";

/** The 16 ways two textures meet at the corners of a tile, in two forms. */
export const TERRAIN_TILES = 32;
const tileNumber = z.number().int().min(1).max(47);
const tileNumbers = z.array(tileNumber);
const tileSize = z.number().int().min(TILE_SIZE_MIN).max(TILE_SIZE_MAX);
const positive = z.number().int().positive();
const pixels = z.number().int().nonnegative();
const { sha256 } = resultMetadataSchema.shape;
const png = z.string().startsWith("data:image/png;base64,");

const terrainTile = z.number().int().min(1).max(TERRAIN_TILES);
const terrainSide = z.enum(["top", "right", "bottom", "left"]);

/** One of the two textures of a terrain, as the user saw it. `sha256` is of
 * the PNG on disk. */
const terrainSourceRefSchema = z.strictObject({
  revision: approvedRevisionSchema,
  sha256,
});
export type TerrainSourceRef = z.infer<typeof terrainSourceRefSchema>;
const terrainSourcesSchema = z.strictObject({
  /** Lies on top; its edge is drawn over the other one. */
  upper: terrainSourceRefSchema,
  lower: terrainSourceRefSchema,
});
export type TerrainSources = z.infer<typeof terrainSourcesSchema>;

/** Local work on a tileset. Every step writes a new result and leaves the one
 * it started from as it was. None of them sends an AI request. */
const tilesetStepSchema = z.discriminatedUnion("type", [
  /** Only the cut and the join work, for opening the set in the Editor. */
  z.strictObject({ type: z.literal("prepare") }),
  z.strictObject({
    type: z.literal("fill"),
    tiles: tileNumbers.min(1),
  }),
  z.strictObject({ type: z.literal("extraTiles") }),
  z.strictObject({ type: z.literal("thinPieces") }),
  /** A texture at another tile size, cut again from the same AI answer. */
  z.strictObject({ type: z.literal("resize"), tileSize }),
  /** Gives one side of a terrain tile back the line its neighbours have. */
  z.strictObject({
    type: z.literal("matchEdge"),
    tile: terrainTile,
    side: terrainSide,
  }),
  /** All 32 tiles again, from the sources as they are now. */
  z.strictObject({
    type: z.literal("rebuild"),
    sources: terrainSourcesSchema,
  }),
]);
export type TilesetStep = z.infer<typeof tilesetStepSchema>;

/** A texture inside a terrain. `name` and `path` are the Asset name and the
 * project-relative PNG at the time the atlas was made. */
const terrainSourceSchema = terrainSourceRefSchema.extend({
  name: z.string().min(1),
  path: z.string().min(1),
  /** The same Asset now: its active Revision, or the same path when only the
   * file was replaced. */
  now: z.discriminatedUnion("state", [
    z.strictObject({ state: z.literal("same") }),
    z.strictObject({
      state: z.literal("changed"),
      revision: approvedRevisionSchema,
      sha256,
      savedAt: z.iso.datetime(),
    }),
    /** A rebuild can't use it: gone, not a PNG, or no longer a texture that
     * fits the other one. */
    z.strictObject({
      state: z.literal("unusable"),
      reason: z.enum(["missing", "unreadable", "size", "seams"]),
      /** Of the file, when there is one. */
      sha256: sha256.optional(),
    }),
  ]),
});
export type TerrainSource = z.infer<typeof terrainSourceSchema>;
export const terrainOriginSchema = z.strictObject({
  upper: terrainSourceSchema,
  lower: terrainSourceSchema,
});
export type TerrainOrigin = z.infer<typeof terrainOriginSchema>;

/** The newest result of one candidate that is neither approved nor set aside.
 * Setting it aside brings back `inputResultId`. */
const tilesetCandidateSchema = z.strictObject({
  resultId: z.uuid(),
  slotId: z.uuid(),
  ordinal: positive,
  /** What made it: the AI answer, a local step or the Editor. */
  madeBy: z.enum([
    "ai",
    "prepare",
    "fill",
    "extraTiles",
    "thinPieces",
    "resize",
    "terrain",
    "matchEdge",
    "rebuild",
    "editor",
  ]),
  /** Missing for an AI answer and a new terrain. */
  inputResultId: z.uuid().optional(),
  /** The AI answer behind an input that was only prepared. It keeps the
   * answer's label on screen. */
  inputPreparedFrom: z.uuid().optional(),
  /** Set when approval adds a Revision to this Asset. */
  correctionParent: approvedRevisionSchema.optional(),
  /** Only on a terrain. */
  terrain: terrainOriginSchema.optional(),
  createdAt: z.iso.datetime(),
});
const tilesetRevisionSchema = z.strictObject({
  revision: approvedRevisionSchema,
  /** 1 for R1. */
  number: positive,
  name: z.string().min(1),
  candidateResultId: z.uuid(),
  /** The AI answer behind an approved candidate that was only prepared. */
  candidatePreparedFrom: z.uuid().optional(),
  result: resultMetadataSchema,
  /** Only on a terrain. */
  terrain: terrainOriginSchema.optional(),
});
const tilesetSchema = z.strictObject({
  /** The job that first asked for it, or the first result of a terrain. A
   * candidate approved after another one of its job goes by its slot. */
  id: z.uuid(),
  name: z.string().min(1),
  /** A terrain is made here from two approved textures, never by a request. */
  content: z.union([
    tilesetContentSchema,
    z.strictObject({ kind: z.literal("terrain") }),
  ]),
  tileSize,
  artType: artTypeSchema,
  /** One per slot at most, in slot order. Once one is approved, only work on
   * the active Revision is listed here. */
  candidates: z.array(tilesetCandidateSchema),
  /** The candidates of the same request that are still open after an approval.
   * Approving one of them makes a tileset of its own. */
  otherCandidates: z.array(tilesetCandidateSchema).optional(),
  /** Oldest first. */
  revisions: z.array(tilesetRevisionSchema),
  /** Missing until a candidate is approved. */
  activeRevisionId: z.uuid().optional(),
});
export type Tileset = z.infer<typeof tilesetSchema>;
export type TilesetCandidate = z.infer<typeof tilesetCandidateSchema>;
export type TilesetRevision = z.infer<typeof tilesetRevisionSchema>;

const atlasCell = positive.max(53);
const joinSchema = z.strictObject({
  direction: z.enum(["sideBySide", "stacked"]),
  /** On the left or on top. */
  first: tileNumber,
  second: tileNumber,
});
const seamCountSchema = z.strictObject({ source: pixels, prepared: pixels });

const inspectedPlatformSchema = z.strictObject({
  kind: z.literal("platform"),
  set: platformSetSchema,
  /** Square cells without gaps, row by row. Tile n is cell n - 1; the extra
   * flat tops and then the extra solid tiles follow the set. */
  atlas: z.strictObject({ columns: positive, rows: positive }),
  /** Extra pictures for tile 3 and tile 10. */
  extras: z.strictObject({ flatTop: pixels, solid: pixels }),
  /** Tiles put together on this computer and the tiles they came from:
   * top left, top right, bottom left, bottom right. */
  filled: z.array(
    z.strictObject({ tile: tileNumber, sources: tileNumbers.length(4) })
  ),
  check: z.strictObject({
    missing: z.array(
      z.strictObject({
        tile: tileNumber,
        /** In the same order as `filled`; `null` when only a new request can
         * draw it. */
        sources: tileNumbers.length(4).nullable(),
      })
    ),
    /** Tiles with art on the outermost line of an open side. */
    blockedSides: z.array(atlasCell),
    /** `null` until every tile is there. */
    joins: z
      .strictObject({
        total: positive,
        breaks: z.array(
          z.strictObject({
            join: joinSchema,
            pixels: positive,
            cells: z.array(z.tuple([atlasCell, atlasCell])).optional(),
          })
        ),
      })
      .nullable(),
  }),
});
const inspectedTextureSchema = z.strictObject({
  kind: z.literal("texture"),
  repeats: textureRepeatsSchema,
  terrainEligible: z.boolean(),
  /** Pixels that jump where two copies meet, out of one tile side. */
  seams: z.strictObject({
    leftToRight: seamCountSchema,
    /** `null` for a texture that only repeats sideways. */
    topToBottom: seamCountSchema.nullable(),
  }),
});
const terrainJoinsSchema = z.strictObject({
  total: positive,
  breaks: z.array(
    z.strictObject({
      first: terrainTile,
      second: terrainTile,
      pixels: positive,
    })
  ),
});
const inspectedTerrainSchema = z.strictObject({
  kind: z.literal("terrain"),
  /** 8 columns and 4 rows without gaps. Tile n is cell n - 1; n - 1 holds the
   * corners the upper texture covers (1 bottom right, 2 bottom left, 4 top
   * right, 8 top left) and 16 for the second centre form. */
  atlas: z.strictObject({ columns: positive, rows: positive }),
  joins: z.strictObject({
    sideBySide: terrainJoinsSchema,
    stacked: terrainJoinsSchema,
  }),
  /** The tile sides behind the breaks, by tile number. A side breaks the join
   * with each of its neighbours. */
  faults: z.array(z.strictObject({ tile: terrainTile, side: terrainSide })),
  /** Set when this result is a matched edge. */
  matched: z
    .strictObject({ tile: terrainTile, side: terrainSide, pixels })
    .nullable(),
});
const inspectionSchema = z.strictObject({
  resultId: z.uuid(),
  /** Of `image`. Sent back so a step or an approval covers what was seen. */
  sha256,
  width: positive,
  height: positive,
  tileSize,
  detail: z.discriminatedUnion("kind", [
    inspectedPlatformSchema,
    inspectedTextureSchema,
    inspectedTerrainSchema,
  ]),
});
/** `image` is the whole tile set or the prepared texture at full size.
 * `source` is a texture cut straight out of the AI answer, without the work. */
const tilesetInspectionSchema = inspectionSchema.extend({
  image: png,
  source: png.nullable(),
});
export type TilesetInspection = z.infer<typeof tilesetInspectionSchema>;

const seenResultInputSchema = importedSourceInputSchema.extend({
  expectedSha256: sha256,
});
export const deriveTilesetInputSchema = z.strictObject({
  actionId: optionalActionId,
  input: seenResultInputSchema.extend({ step: tilesetStepSchema }),
});
export type DeriveTilesetInput = z.infer<typeof deriveTilesetInputSchema>;
export const approveTilesetInputSchema = z.strictObject({
  actionId: optionalActionId,
  input: seenResultInputSchema.extend({
    /** Required for a new Asset; a later Revision keeps the name. */
    name: assetNameSchema.optional(),
    /** True after the user accepts joins, sides or seams that failed. */
    acceptFaults: z.boolean(),
    /** Correlates one approval attempt with core diagnostics (the Log ID). */
    operationId: z.uuid().optional(),
  }),
});
export type ApproveTilesetInput = z.infer<typeof approveTilesetInputSchema>;

/** Draws terrain tiles without saving them: all of them for the preview, one
 * by one while an atlas is built. */
export const drawTerrainInputSchema = projectAssetsInputSchema.extend({
  /** The atlas a rebuild starts from. It takes every source that its `now`
   * calls usable; without it both need an intact approved Revision. */
  resultId: z.uuid().optional(),
  sources: terrainSourcesSchema,
  tiles: z.array(terrainTile).min(1).max(TERRAIN_TILES),
});
export type DrawTerrainInput = z.infer<typeof drawTerrainInputSchema>;
export const buildTerrainInputSchema = z.strictObject({
  actionId: optionalActionId,
  input: projectAssetsInputSchema.extend({
    /** Suggested at approval. */
    name: assetNameSchema,
    sources: terrainSourcesSchema,
  }),
});
export type BuildTerrainInput = z.infer<typeof buildTerrainInputSchema>;
/** The texture inside an atlas, or the same source as it is on disk now. */
export const terrainSourceInputSchema = importedSourceInputSchema.extend({
  source: z.enum(["upper", "lower"]),
  version: z.enum(["inAtlas", "now"]),
});
export type TerrainSourceInput = z.infer<typeof terrainSourceInputSchema>;

const storageFullSchema = z.strictObject({
  neededBytes: positive,
  /** Missing when the system does not say. */
  freeBytes: pixels.optional(),
});
export type TilesetStorageFull = z.infer<typeof storageFullSchema>;

export const tilesetErrors = {
  ACTION_CONFLICT: actionConflict,
  PROJECT_REQUIRED: { message: "Open the project first." },
  ARTIFACT_UNAVAILABLE: {
    message: "This tileset can't be read. Check the project files.",
  },
  SHEET_UNREADABLE: {
    message:
      "The picture from the AI doesn't follow the tile layout, so it can't be cut into tiles. Make this candidate again.",
  },
  STEP_NOT_ALLOWED: {
    message: "This step doesn't fit the tileset. Review it again.",
  },
  TILES_MISSING: {
    message: "Fill the missing tiles before approval.",
  },
  FAULTS_NOT_ACCEPTED: {
    message: "Some joins or outer sides failed. Review them before approval.",
  },
  PROCESSING_LIMIT: {
    message: "The tileset exceeds the local processing budget.",
  },
  STALE_PREVIEW: { message: "The preview changed. Review it again." },
  ALREADY_APPROVED: { message: "This candidate is already approved." },
  SET_DECIDED: {
    message:
      "Another version of this candidate is already approved. Change the approved tileset instead.",
  },
  CORRECTION_PARENT_INVALID: approvalErrors.CORRECTION_PARENT_INVALID,
  NAME_REQUIRED: approvalErrors.NAME_REQUIRED,
  SOURCES_DONT_FIT: {
    message:
      "These two textures don't fit together. Use the same tile size and art type.",
  },
  SOURCE_CHANGED: {
    message: "A source texture changed. Look at it again before you build.",
  },
  SOURCE_UNAVAILABLE: {
    message: "A source texture can't be read. Check the project files.",
  },
  STORAGE_FULL: {
    message: "The disk is full. Free up some space, then try again.",
    data: storageFullSchema,
  },
  WRITE_FAILED: {
    message:
      "Could not save the tileset. Check storage and permissions, then retry.",
  },
};
export const tilesetErrorSchema = z.enum([
  "ACTION_CONFLICT",
  "PROJECT_REQUIRED",
  "ARTIFACT_UNAVAILABLE",
  "SHEET_UNREADABLE",
  "STEP_NOT_ALLOWED",
  "TILES_MISSING",
  "FAULTS_NOT_ACCEPTED",
  "PROCESSING_LIMIT",
  "STALE_PREVIEW",
  "ALREADY_APPROVED",
  "SET_DECIDED",
  "CORRECTION_PARENT_INVALID",
  "NAME_REQUIRED",
  "SOURCES_DONT_FIT",
  "SOURCE_CHANGED",
  "SOURCE_UNAVAILABLE",
  "WRITE_FAILED",
]);
export type TilesetErrorCode = z.infer<typeof tilesetErrorSchema>;

const err = z.strictObject({ Err: tilesetErrorSchema });
export const tilesetListResultSchema = z.union([
  z.strictObject({ Ok: z.array(tilesetSchema) }),
  err,
]);
/** The native answer; its two pictures travel next to it as buffers. */
export const nativeTilesetInspectionResultSchema = z.union([
  z.strictObject({ Ok: inspectionSchema }),
  err,
]);
export const tilesetStepResultSchema = z.union([
  z.strictObject({ Ok: resultMetadataSchema }),
  z.strictObject({ StorageFull: storageFullSchema }),
  err,
]);
const terrainPictureSchema = z.strictObject({
  sha256,
  width: positive,
  height: positive,
  tileSize,
});
/** The native answer; its picture travels next to it as a buffer. */
export const nativeTerrainPictureResultSchema = z.union([
  z.strictObject({ Ok: terrainPictureSchema }),
  err,
]);
const terrainPngSchema = terrainPictureSchema.extend({ image: png });
export type TerrainPicture = z.infer<typeof terrainPngSchema>;
export type TerrainPictureResult = { Ok: TerrainPicture } | z.infer<typeof err>;
export const tilesetApprovalResultSchema = z.union([
  z.strictObject({ Ok: approvalSchema }),
  err,
]);
export type TilesetListResult = z.infer<typeof tilesetListResultSchema>;
export type TilesetInspectionResult =
  | { Ok: TilesetInspection }
  | z.infer<typeof err>;
export type TilesetStepResult = z.infer<typeof tilesetStepResultSchema>;
export type TilesetApprovalResult = z.infer<typeof tilesetApprovalResultSchema>;

const coverMetadataSchema = z.strictObject({
  tiles: atlasCell.nullable(),
  faultTiles: pixels,
});
const tilesetCoverSchema = coverMetadataSchema.extend({ image: png });
export const nativeTilesetCoverResultSchema = z.union([
  z.strictObject({ Ok: coverMetadataSchema }),
  err,
]);
export type TilesetCover = z.infer<typeof tilesetCoverSchema>;
export type TilesetCoverResult = { Ok: TilesetCover } | z.infer<typeof err>;

export const tilesetsContract = {
  cover: oc
    .errors(tilesetErrors)
    .input(importedSourceInputSchema)
    .output(tilesetCoverSchema),
  list: oc
    .errors(tilesetErrors)
    .input(projectAssetsInputSchema)
    .output(z.array(tilesetSchema)),
  inspect: oc
    .errors(tilesetErrors)
    .input(importedSourceInputSchema)
    .output(tilesetInspectionSchema),
  derive: oc
    .errors(tilesetErrors)
    .input(deriveTilesetInputSchema)
    .output(resultMetadataSchema),
  /** Cells in the order that was asked, at most 8 in a row. */
  drawTerrain: oc
    .errors(tilesetErrors)
    .input(drawTerrainInputSchema)
    .output(terrainPngSchema),
  buildTerrain: oc
    .errors(tilesetErrors)
    .input(buildTerrainInputSchema)
    .output(resultMetadataSchema),
  terrainSource: oc
    .errors(tilesetErrors)
    .input(terrainSourceInputSchema)
    .output(terrainPngSchema),
  approve: oc
    .errors(tilesetErrors)
    .input(approveTilesetInputSchema)
    .output(approvalSchema),
};
