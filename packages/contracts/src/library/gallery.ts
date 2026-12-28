import { oc } from "@orpc/contract";
import { z } from "zod";

import { resultMetadataSchema } from "../assets/candidate";
import { projectAssetsInputSchema } from "../assets/import-png";
import { artTypeSchema } from "../jobs/art-type";
import { generationRecordEntrySchema } from "../projects/project";
import { galleryListInputSchema, galleryTagFields } from "./tags";

export const galleryResultInputSchema = projectAssetsInputSchema.extend({
  resultId: z.uuid(),
});
export const galleryPreviewInputSchema = galleryResultInputSchema.extend({
  artifact: z.enum(["result", "source"]).optional(),
});
export type GalleryPreviewInput = z.infer<typeof galleryPreviewInputSchema>;

const galleryCandidateSchema = z.strictObject({
  result: resultMetadataSchema,
  origin: z.enum(["ai", "import", "local"]),
  targetSize: z
    .strictObject({
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    })
    .nullable(),
  artType: artTypeSchema.nullable(),
  sourceOnly: z.boolean().optional(),
  /** The saved result this local result was made from. */
  parentResultId: z.uuid().optional(),
  /** The imported file's name. Older imports have none. */
  fileName: z.string().min(1).optional(),
  operation: z
    .enum([
      "pixelGrid",
      "integerScale",
      "scaleRemoved",
      "hdResize",
      "background",
      "alphaThreshold",
      "cleanup",
      "palette",
      "colorVariant",
    ])
    .optional(),
});
export type GalleryCandidate = z.infer<typeof galleryCandidateSchema>;
const galleryRevisionSchema = generationRecordEntrySchema.required({
  approvedRevision: true,
  revisionResult: true,
  activeRevision: true,
});
export const gallerySchema = z.strictObject({
  candidates: z.array(galleryCandidateSchema),
  approved: z.array(
    galleryRevisionSchema.extend({ activeRevision: z.literal(true) })
  ),
  previous: z.array(
    galleryRevisionSchema.extend({ activeRevision: z.literal(false) })
  ),
  /** Every imported PNG, whether or not an Asset already uses it. */
  imports: z.array(galleryCandidateSchema),
  unreadableRecords: z.number().int().positive().optional(),
  ...galleryTagFields,
});
export type Gallery = z.infer<typeof gallerySchema>;

export const galleryErrors = {
  PROJECT_REQUIRED: {
    message: "Open the project before browsing the Library.",
  },
  RECORD_INVALID: {
    message: "Could not read the saved records. Check the project files.",
  },
  CATALOG_UNAVAILABLE: {
    message:
      "Could not read the Library catalog. Check local storage and retry.",
  },
  FILTER_INVALID: { message: "Enter a valid Library filter." },
  MEDIA_MISSING: { message: "The saved PNG could not be found." },
  MEDIA_INVALID: { message: "The saved PNG does not match its record." },
  MEDIA_DECODE_FAILED: { message: "The saved PNG could not be decoded." },
  ARTIFACT_UNAVAILABLE: {
    message: "Preview unavailable. Check the saved project files.",
  },
};
const galleryErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "RECORD_INVALID",
  "CATALOG_UNAVAILABLE",
  "ARTIFACT_UNAVAILABLE",
  "FILTER_INVALID",
  "MEDIA_MISSING",
  "MEDIA_INVALID",
  "MEDIA_DECODE_FAILED",
]);
const pngSchema = z.string().startsWith("data:image/png;base64,");
const galleryErrorResultSchema = z.strictObject({ Err: galleryErrorSchema });

export const catalogNeedsRebuildResultSchema = z.union([
  z.strictObject({ Ok: z.boolean() }),
  galleryErrorResultSchema,
]);
export type CatalogNeedsRebuildResult = z.infer<
  typeof catalogNeedsRebuildResultSchema
>;

export const galleryListResultSchema = z.union([
  z.strictObject({ Ok: gallerySchema }),
  galleryErrorResultSchema,
]);
export const galleryPreviewMetadataResultSchema = z.union([
  z.strictObject({ Ok: z.null() }),
  galleryErrorResultSchema,
]);
export const galleryPreviewResultSchema = z.union([
  z.strictObject({ Ok: pngSchema }),
  galleryErrorResultSchema,
]);
export type GalleryListResult = z.infer<typeof galleryListResultSchema>;
export type GalleryPreviewResult = z.infer<typeof galleryPreviewResultSchema>;

export const libraryContract = {
  catalogNeedsRebuild: oc
    .errors(galleryErrors)
    .input(galleryListInputSchema.pick({ projectId: true }))
    .output(z.boolean()),
  list: oc
    .errors(galleryErrors)
    .input(galleryListInputSchema)
    .output(gallerySchema),
  preview: oc
    .errors(galleryErrors)
    .input(galleryPreviewInputSchema)
    .output(pngSchema),
};
