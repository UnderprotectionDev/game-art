import { oc } from "@orpc/contract";
import { z } from "zod";

import {
  applyPixelGridInputSchema,
  gridPreviewMetadataSchema,
} from "../editing/pixel-grid";
import { approvedRevisionSchema } from "../projects/project";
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

export const approvalInputSchema = importedSourceInputSchema.extend({
  expectedSha256: resultMetadataSchema.shape.sha256,
  correctionParent: approvedRevisionSchema.optional(),
  prepared: z
    .strictObject({
      request: applyPixelGridInputSchema,
      metadata: gridPreviewMetadataSchema,
    })
    .nullable(),
});

const approvalSchema = z.strictObject({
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
    message: "Review the Candidate at Target Size before approval.",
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
