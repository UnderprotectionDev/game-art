import { oc } from "@orpc/contract";
import { z } from "zod";

import {
  applyPixelGridInputSchema,
  gridPreviewMetadataSchema,
} from "../editing/pixel-grid";
import { assetTagsSchema } from "../library/tags";
import { approvedRevisionSchema } from "../projects/project";
import { trimUnicodeWhitespace } from "../text";
import { resultMetadataSchema } from "./candidate";
import {
  importedSourceInputSchema,
  projectAssetsInputSchema,
} from "./import-png";

const approvedRevisionPreviewInputSchema = projectAssetsInputSchema.extend({
  revisionId: z.uuid(),
});
export type ApprovedRevisionPreviewInput = z.infer<
  typeof approvedRevisionPreviewInputSchema
>;

export const ASSET_NAME_MAX_LENGTH = 80;
/** Trimmed, 1 to 80 characters, no control characters. */
export const assetNameSchema = z
  .string()
  .overwrite(trimUnicodeWhitespace)
  .min(1)
  .max(ASSET_NAME_MAX_LENGTH)
  .refine((name) => !/\p{Cc}/u.test(name), "No control characters");

export const approvalInputSchema = importedSourceInputSchema.extend({
  /** Required for a new Asset or separate variant; corrections keep the name. */
  name: assetNameSchema.optional(),
  /** Saved with a new Asset or separate variant; corrections keep the tags. */
  tags: assetTagsSchema.optional(),
  /** Correlates one approval attempt with core diagnostics (the Log ID). */
  operationId: z.uuid().optional(),
  expectedSha256: resultMetadataSchema.shape.sha256,
  correctionParent: approvedRevisionSchema.optional(),
  prepared: z
    .strictObject({
      request: applyPixelGridInputSchema,
      metadata: gridPreviewMetadataSchema,
    })
    .nullable(),
});

export const approvalSchema = z.strictObject({
  assetId: z.uuid(),
  revisionId: z.uuid(),
  candidateResultId: z.uuid(),
  revision: resultMetadataSchema,
});

export const approvalErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "ARTIFACT_UNAVAILABLE",
  "STALE_PREVIEW",
  "PREPARATION_REQUIRED",
  "ALREADY_APPROVED",
  "CORRECTION_PARENT_INVALID",
  "WRITE_FAILED",
  "NAME_REQUIRED",
  "TAGS_INVALID",
  "TILESET_CHECK_REQUIRED",
  "REFERENCE_CHECK_REQUIRED",
]);

export const approvalErrors = {
  PROJECT_REQUIRED: { message: "Open the project first." },
  ARTIFACT_UNAVAILABLE: {
    message:
      "The selected Candidate is missing or invalid. Check the project files.",
  },
  STALE_PREVIEW: {
    message: "The prepared preview changed. Review the Candidate again.",
  },
  PREPARATION_REQUIRED: {
    message: "Prepare the Candidate at its sprite size before approval.",
  },
  ALREADY_APPROVED: {
    message:
      "This Candidate has already been approved with different prepared pixels.",
  },
  CORRECTION_PARENT_INVALID: {
    message:
      "This correction does not belong to the active Revision. Open the active Revision and try again.",
  },
  WRITE_FAILED: {
    message:
      "Could not save the approved Revision. Check storage and permissions, then retry.",
  },
  NAME_REQUIRED: { message: "Enter an Asset name of 1 to 80 characters." },
  TAGS_INVALID: { message: "Enter valid Asset tags." },
  TILESET_CHECK_REQUIRED: {
    message:
      "This picture can't replace a tileset, because its tiles can't be checked any more. Make changes in the Tilesets tab.",
  },
  REFERENCE_CHECK_REQUIRED: {
    message:
      "Compare this Candidate with its Reference images in Jobs first. Both answers must be Yes.",
  },
};

export const approvalResultSchema = z.union([
  z.strictObject({ Ok: approvalSchema }),
  z.strictObject({ Err: approvalErrorSchema }),
]);

export type ApprovalInput = z.infer<typeof approvalInputSchema>;
export type ApprovalResult = z.infer<typeof approvalResultSchema>;
export type Approval = z.infer<typeof approvalSchema>;

export const approvalContract = {
  approvedRevisionPreview: oc
    .errors({
      ARTIFACT_UNAVAILABLE: {
        message: "The approved Revision preview is unavailable.",
      },
    })
    .input(approvedRevisionPreviewInputSchema)
    .output(z.string().startsWith("data:image/png;base64,")),
  approve: oc
    .errors(approvalErrors)
    .input(approvalInputSchema)
    .output(approvalSchema),
};
