import { oc } from "@orpc/contract";
import { z } from "zod";

import { projectAssetsInputSchema } from "./import-png";

export const discardCandidatesInputSchema = projectAssetsInputSchema.extend({
  /** The selected result and the earlier steps that go with it. */
  resultIds: z.array(z.uuid()).min(1).max(500),
});
export const restoreDiscardedInputSchema = projectAssetsInputSchema.extend({
  discardId: z.uuid(),
});
const discardedCandidatesSchema = z.strictObject({
  discardId: z.uuid(),
  removed: z.array(z.uuid()).min(1),
});
const restoredCandidatesSchema = z.strictObject({
  restored: z.array(z.uuid()).min(1),
});

export const discardErrorSchema = z.enum([
  "PROJECT_REQUIRED",
  "ARTIFACT_UNAVAILABLE",
  "JOB_RESULT",
  "APPROVED_USE",
  "IN_USE",
  "WRITE_FAILED",
  "RESTORE_UNAVAILABLE",
  "RESTORE_BLOCKED",
  "RESTORE_MEDIA_UNAVAILABLE",
]);
export const discardErrors = {
  PROJECT_REQUIRED: { message: "Open the project first." },
  ARTIFACT_UNAVAILABLE: {
    message:
      "This Candidate cannot be removed because its saved files are missing or shared. Reopen the project to check them.",
  },
  JOB_RESULT: {
    message: "Generated Candidates stay with their Job and cannot be removed.",
  },
  APPROVED_USE: {
    message:
      "An approved Asset was made from this Candidate, so it stays in the project.",
  },
  IN_USE: {
    message:
      "Another Candidate was made from this one. Remove that Candidate first.",
  },
  WRITE_FAILED: {
    message:
      "Could not move the files. Nothing was changed. Check storage and folder permissions, then try again.",
  },
  RESTORE_UNAVAILABLE: {
    message: "The removed Candidates can no longer be brought back here.",
  },
  RESTORE_BLOCKED: {
    message:
      "Undo the removal of the image this Candidate was made from first.",
  },
  RESTORE_MEDIA_UNAVAILABLE: {
    message:
      "An image is missing or damaged. Put the original file back and retry Undo.",
  },
};

export const discardResultSchema = z.union([
  z.strictObject({ Ok: discardedCandidatesSchema }),
  z.strictObject({ Err: discardErrorSchema }),
]);
export const restoreResultSchema = z.union([
  z.strictObject({ Ok: restoredCandidatesSchema }),
  z.strictObject({ Err: discardErrorSchema }),
]);
export type DiscardCandidatesInput = z.infer<
  typeof discardCandidatesInputSchema
>;
export type RestoreDiscardedInput = z.infer<typeof restoreDiscardedInputSchema>;
export type DiscardResult = z.infer<typeof discardResultSchema>;
export type RestoreResult = z.infer<typeof restoreResultSchema>;

export const discardContract = {
  discardCandidates: oc
    .errors(discardErrors)
    .input(discardCandidatesInputSchema)
    .output(discardedCandidatesSchema),
  restoreDiscarded: oc
    .errors(discardErrors)
    .input(restoreDiscardedInputSchema)
    .output(restoredCandidatesSchema),
};
