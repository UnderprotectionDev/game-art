import { z } from "zod";

import { resultMetadataSchema } from "../assets/candidate";

/** Pictures one request sends unless Codex is known to take fewer. More need a
 * recorded acceptance with a real session (ticket 30.02). */
export const REFERENCE_LIMIT = 2;

export const referencePurposeSchema = z.enum(["character", "pose", "style"]);
export type ReferencePurpose = z.infer<typeof referencePurposeSchema>;

/** A saved picture and what Codex should take from it. The result ID pins the
 * exact Revision, Candidate or imported PNG. */
export const pickedReferenceSchema = z.strictObject({
  resultId: z.uuid(),
  purpose: referencePurposeSchema,
  expectedSha256: resultMetadataSchema.shape.sha256.optional(),
});
export type PickedReference = z.infer<typeof pickedReferenceSchema>;

export function referencesAreDistinct(items: readonly PickedReference[]) {
  return new Set(items.map(({ resultId }) => resultId)).size === items.length;
}

/** `kept` names the pictures the user picked but chose not to send. The core
 * enforces the limit on `sent`, so its error can explain it. */
export const jobReferencesSchema = z
  .strictObject({
    sent: z.array(pickedReferenceSchema).min(1).max(16),
    kept: z.array(pickedReferenceSchema).max(16),
  })
  .refine(
    ({ sent, kept }) => referencesAreDistinct([...sent, ...kept]),
    "Pick each picture once."
  );
export type JobReferences = z.infer<typeof jobReferencesSchema>;
