import { oc } from "@orpc/contract";
import { z } from "zod";

import { projectAssetsInputSchema } from "../assets/import-png";

export const MAX_SET_ASIDE_RESULTS = 500;

export const renameAssetInputSchema = projectAssetsInputSchema.extend({
  assetId: z.uuid(),
  name: z.string().min(1),
});
export type RenameAssetInput = z.infer<typeof renameAssetInputSchema>;

export const saveSetAsideInputSchema = projectAssetsInputSchema.extend({
  resultIds: z.array(z.uuid()).min(1).max(MAX_SET_ASIDE_RESULTS),
  setAside: z.boolean(),
});
export type SaveSetAsideInput = z.infer<typeof saveSetAsideInputSchema>;

export const libraryNoteErrors = {
  PROJECT_REQUIRED: { message: "Open the project first." },
  RECORD_INVALID: { message: "Could not validate the saved records." },
  ASSET_REQUIRED: { message: "Choose an approved Asset first." },
  NAME_INVALID: { message: "Enter a name with 1 to 80 characters." },
  CANDIDATE_REQUIRED: { message: "Choose a saved Candidate first." },
  NOTE_WRITE_FAILED: {
    message: "Could not save the change. Check the project folder and retry.",
  },
};

const libraryNoteErrorResultSchema = z.strictObject({
  Err: z.enum([
    "PROJECT_REQUIRED",
    "RECORD_INVALID",
    "ASSET_REQUIRED",
    "NAME_INVALID",
    "CANDIDATE_REQUIRED",
    "NOTE_WRITE_FAILED",
  ]),
});

export const renameAssetResultSchema = z.union([
  z.strictObject({ Ok: z.string().min(1) }),
  libraryNoteErrorResultSchema,
]);
export type RenameAssetResult = z.infer<typeof renameAssetResultSchema>;

export const setAsideResultSchema = z.union([
  z.strictObject({ Ok: z.array(z.uuid()) }),
  libraryNoteErrorResultSchema,
]);
export type SetAsideResult = z.infer<typeof setAsideResultSchema>;

export const libraryNotesContract = {
  renameAsset: oc
    .errors(libraryNoteErrors)
    .input(renameAssetInputSchema)
    .output(z.string().min(1)),
  setAside: oc
    .errors(libraryNoteErrors)
    .input(projectAssetsInputSchema)
    .output(z.array(z.uuid())),
  saveSetAside: oc
    .errors(libraryNoteErrors)
    .input(saveSetAsideInputSchema)
    .output(z.array(z.uuid())),
};
