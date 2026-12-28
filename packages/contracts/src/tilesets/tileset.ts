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

const tileNumber = z.number().int().min(1).max(47);
const tileNumbers = z.array(tileNumber);
const tileSize = z.number().int().min(TILE_SIZE_MIN).max(TILE_SIZE_MAX);
const positive = z.number().int().positive();
const pixels = z.number().int().nonnegative();
const { sha256 } = resultMetadataSchema.shape;
const png = z.string().startsWith("data:image/png;base64,");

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
]);
export type TilesetStep = z.infer<typeof tilesetStepSchema>;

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
    "editor",
  ]),
  /** Missing for an AI answer. */
  inputResultId: z.uuid().optional(),
  /** The AI answer behind an input that was only prepared. It keeps the
   * answer's label on screen. */
  inputPreparedFrom: z.uuid().optional(),
  /** Set when approval adds a Revision to this Asset. */
  correctionParent: approvedRevisionSchema.optional(),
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
});
const tilesetSchema = z.strictObject({
  /** The job that first asked for it. */
  id: z.uuid(),
  name: z.string().min(1),
  content: tilesetContentSchema,
  tileSize,
  artType: artTypeSchema,
  /** One per slot at most, in slot order. Approving one decides the set, so
   * from then on only work on the active Revision is listed. */
  candidates: z.array(tilesetCandidateSchema),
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
  /** Pixels that jump where two copies meet, out of one tile side. */
  seams: z.strictObject({
    leftToRight: seamCountSchema,
    /** `null` for a texture that only repeats sideways. */
    topToBottom: seamCountSchema.nullable(),
  }),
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
      "Another candidate of this tileset is already approved. Change the approved tileset instead.",
  },
  CORRECTION_PARENT_INVALID: approvalErrors.CORRECTION_PARENT_INVALID,
  NAME_REQUIRED: approvalErrors.NAME_REQUIRED,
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
  err,
]);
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
  approve: oc
    .errors(tilesetErrors)
    .input(approveTilesetInputSchema)
    .output(approvalSchema),
};
