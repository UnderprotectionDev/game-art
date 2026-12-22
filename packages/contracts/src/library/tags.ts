import { oc } from "@orpc/contract";
import { z } from "zod";

import { projectAssetsInputSchema } from "../assets/import-png";

export const MAX_ASSET_TAGS = 32;
export const MAX_ASSET_TAG_LENGTH = 48;
export const MAX_LIBRARY_SEARCH_LENGTH = 128;

function boundedText(limit: number) {
  return z
    .string()
    .refine((value) => value.length <= limit && !/\p{Cc}/u.test(value));
}

const tagSchema = boundedText(MAX_ASSET_TAG_LENGTH).refine((value) =>
  /\P{White_Space}/u.test(value)
);
export const assetTagsSchema = z.array(tagSchema).max(MAX_ASSET_TAGS);

export const galleryListInputSchema = projectAssetsInputSchema.extend({
  filter: z
    .strictObject({
      text: boundedText(MAX_LIBRARY_SEARCH_LENGTH).optional(),
      tag: boundedText(MAX_ASSET_TAG_LENGTH).optional(),
    })
    .optional(),
});
export type GalleryListInput = z.infer<typeof galleryListInputSchema>;

export const galleryTagFields = {
  assetTags: z.record(z.uuid(), assetTagsSchema.nullable()).optional(),
  tagOptions: z.array(tagSchema).optional(),
  matchedResults: z.array(z.uuid()).optional(),
};

export const saveAssetTagsInputSchema = projectAssetsInputSchema.extend({
  assetId: z.uuid(),
  tags: assetTagsSchema,
});
export type SaveAssetTagsInput = z.infer<typeof saveAssetTagsInputSchema>;

export const saveAssetTagsErrors = {
  PROJECT_REQUIRED: { message: "Open the project before editing tags." },
  RECORD_INVALID: { message: "Could not validate the saved approval records." },
  ASSET_REQUIRED: { message: "Choose an approved Asset before editing tags." },
  TAGS_INVALID: { message: "Enter valid Asset tags." },
  TAGS_WRITE_FAILED: {
    message: "Could not save tags. Check the project folder and retry.",
  },
};

export const saveAssetTagsResultSchema = z.union([
  z.strictObject({ Ok: assetTagsSchema }),
  z.strictObject({
    Err: z.enum([
      "PROJECT_REQUIRED",
      "RECORD_INVALID",
      "ASSET_REQUIRED",
      "TAGS_INVALID",
      "TAGS_WRITE_FAILED",
    ]),
  }),
]);
export type SaveAssetTagsResult = z.infer<typeof saveAssetTagsResultSchema>;

export const assetTagsContract = {
  saveAssetTags: oc
    .errors(saveAssetTagsErrors)
    .input(saveAssetTagsInputSchema)
    .output(assetTagsSchema),
};
