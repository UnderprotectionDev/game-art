import { oc } from "@orpc/contract";
import { z } from "zod";

import { actionConflict, optionalActionId } from "../action-id";
import { resultMetadataSchema } from "../assets/candidate";
import { projectAssetsInputSchema } from "../assets/import-png";
import { approvedRevisionSchema } from "../projects/project";
import { trimUnicodeWhitespace } from "../text";
import { vfxPartRoleSchema } from "../vfx/intent";
import { pickedReferenceSchema, referencesAreDistinct } from "./picked";

export const REFERENCE_SET_NAME_MAX_LENGTH = 80;
const REFERENCE_SET_MAX_ITEMS = 64;

const nameSchema = z
  .string()
  .overwrite(trimUnicodeWhitespace)
  .min(1)
  .max(REFERENCE_SET_NAME_MAX_LENGTH)
  .refine((name) => !/\p{Cc}/u.test(name), "No control characters");

/** `part` is what the picture gives an effect. Other requests use `purpose`. */
const setPictureSchema = pickedReferenceSchema.extend({
  part: vfxPartRoleSchema.optional(),
});

export const saveReferenceSetInputSchema = projectAssetsInputSchema.extend({
  actionId: optionalActionId,
  /** Replaces the saved set with this ID; a new set has none. */
  editingId: z.uuid().optional(),
  name: nameSchema,
  items: z
    .array(setPictureSchema)
    .max(REFERENCE_SET_MAX_ITEMS)
    .refine(referencesAreDistinct, "A set holds each picture once."),
});
export const deleteReferenceSetInputSchema = projectAssetsInputSchema.extend({
  setId: z.uuid(),
});

/** The exact saved picture an item was added as. */
const referenceSetItemSchema = setPictureSchema.extend({
  sourceId: z.uuid(),
  sha256: resultMetadataSchema.shape.sha256,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** Null while the picture is not an approved Asset. */
  revision: approvedRevisionSchema.nullable(),
  /** False when the picture is missing or no longer matches this item. */
  available: z.boolean(),
});
const referenceSetSchema = z.strictObject({
  id: z.uuid(),
  name: nameSchema,
  items: z.array(referenceSetItemSchema),
});
const referenceSetListSchema = z.strictObject({
  sets: z.array(referenceSetSchema),
  /** Set files that could not be read. They stay unchanged in the project. */
  damaged: z.array(z.uuid()),
});

const checkedPurposeSchema = z.enum(["character", "pose"]);
/** One question a Candidate's reviewer answers before it can be approved. */
const referenceCheckSchema = z.strictObject({
  purpose: checkedPurposeSchema,
  /** The Reference the answer compares with. */
  resultId: z.uuid(),
  answer: z.enum(["yes", "no"]).nullable(),
});
const referenceChecksSchema = z.array(referenceCheckSchema);
export const listReferenceChecksInputSchema = projectAssetsInputSchema.extend({
  resultId: z.uuid(),
});
export const answerReferenceCheckInputSchema =
  listReferenceChecksInputSchema.extend({
    purpose: checkedPurposeSchema,
    referenceResultId: z.uuid(),
    answer: z.enum(["yes", "no"]),
  });

export const referenceErrorSchema = z.enum([
  "ACTION_CONFLICT",
  "PROJECT_REQUIRED",
  "INVALID_NAME",
  "INVALID_ITEMS",
  "PICTURE_UNAVAILABLE",
  "RECORD_NOT_FOUND",
  "WRITE_FAILED",
  "READ_FAILED",
]);
export const referenceErrors = {
  ACTION_CONFLICT: actionConflict,
  PROJECT_REQUIRED: { message: "Open the project first." },
  INVALID_NAME: { message: "Enter a set name of 1 to 80 characters." },
  INVALID_ITEMS: { message: "A Reference Set holds each picture once." },
  PICTURE_UNAVAILABLE: {
    message: "This picture is missing or damaged. Check the project files.",
  },
  RECORD_NOT_FOUND: { message: "This Reference Set no longer exists." },
  WRITE_FAILED: {
    message: "Could not save the change. Check storage and permissions.",
  },
  READ_FAILED: {
    message: "Could not read the Reference Sets. Check the project files.",
  },
};

const errorResultSchema = z.strictObject({ Err: referenceErrorSchema });
export const listReferenceSetsResultSchema = z.union([
  z.strictObject({ Ok: referenceSetListSchema }),
  errorResultSchema,
]);
export const saveReferenceSetResultSchema = z.union([
  z.strictObject({ Ok: referenceSetSchema }),
  errorResultSchema,
]);
export const deleteReferenceSetResultSchema = z.union([
  z.strictObject({ Ok: z.null() }),
  errorResultSchema,
]);
export const referenceChecksResultSchema = z.union([
  z.strictObject({ Ok: referenceChecksSchema }),
  errorResultSchema,
]);

export type ReferenceSet = z.infer<typeof referenceSetSchema>;
export type ReferenceSetItem = z.infer<typeof referenceSetItemSchema>;
export type ReferenceSetList = z.infer<typeof referenceSetListSchema>;
export type ReferenceCheck = z.infer<typeof referenceCheckSchema>;
export type SaveReferenceSetInput = z.infer<typeof saveReferenceSetInputSchema>;
export type DeleteReferenceSetInput = z.infer<
  typeof deleteReferenceSetInputSchema
>;
export type ListReferenceChecksInput = z.infer<
  typeof listReferenceChecksInputSchema
>;
export type AnswerReferenceCheckInput = z.infer<
  typeof answerReferenceCheckInputSchema
>;
export type ListReferenceSetsResult = z.infer<
  typeof listReferenceSetsResultSchema
>;
export type SaveReferenceSetResult = z.infer<
  typeof saveReferenceSetResultSchema
>;
export type DeleteReferenceSetResult = z.infer<
  typeof deleteReferenceSetResultSchema
>;
export type ReferenceChecksResult = z.infer<typeof referenceChecksResultSchema>;

export const referencesContract = {
  listSets: oc
    .errors(referenceErrors)
    .input(projectAssetsInputSchema)
    .output(referenceSetListSchema),
  saveSet: oc
    .errors(referenceErrors)
    .input(saveReferenceSetInputSchema)
    .output(referenceSetSchema),
  deleteSet: oc
    .errors(referenceErrors)
    .input(deleteReferenceSetInputSchema)
    .output(z.null()),
  checks: oc
    .errors(referenceErrors)
    .input(listReferenceChecksInputSchema)
    .output(referenceChecksSchema),
  answerCheck: oc
    .errors(referenceErrors)
    .input(answerReferenceCheckInputSchema)
    .output(referenceChecksSchema),
};
