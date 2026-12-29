import { z } from "zod";

import { clipOptions } from "../animations/clip";
import { clipTargetSchema, clipTrackSchema } from "../animations/clip-editor";
import {
  colorVariantRgbSchema,
  localSeedSchema,
} from "../editing/color-variant";
import { facingSchema } from "./view-intent";

const colorFamilySchema = z.enum([
  "black",
  "grey",
  "white",
  "red",
  "orange",
  "brown",
  "tan",
  "yellow",
  "green",
  "teal",
  "blue",
  "purple",
  "pink",
]);
export type ColorFamily = z.infer<typeof colorFamilySchema>;

export const clipMatchInputSchema = z.strictObject({
  projectId: z.uuid(),
  characterAssetId: z.uuid(),
  action: clipOptions.shape.name,
  facing: facingSchema,
  /** Picks one of the approved colors that fit equally well. No AI reads it. */
  seed: localSeedSchema,
  /** The color groups to match; null for every one that is not shared. */
  families: z.array(colorFamilySchema).nullable(),
});
export type ClipMatchInput = z.infer<typeof clipMatchInputSchema>;

/** The longest name a user can give a color group. */
export const clipMaterialNameLength = 40;

export const saveClipMatchInputSchema = z.strictObject({
  input: clipMatchInputSchema,
  /** Of the preview the user looked at. */
  expectedSha256: z.string().length(64),
  names: z.array(
    z.strictObject({
      family: colorFamilySchema,
      name: z.string().max(clipMaterialNameLength),
    })
  ),
  /** The same ID returns what an earlier attempt already saved. */
  operationId: z.uuid(),
});
export type SaveClipMatchInput = z.infer<typeof saveClipMatchInputSchema>;

const groupSchema = z.strictObject({
  family: colorFamilySchema,
  /** The approved colors it takes. */
  to: colorFamilySchema,
  selected: z.boolean(),
  /** An approved direction has a little of these colors too, so a part of the
   * clip may be right as it is. */
  shared: z.boolean(),
  /** The most used color first. */
  mappings: z
    .array(
      z.strictObject({
        source: colorVariantRgbSchema,
        target: colorVariantRgbSchema,
      })
    )
    .min(1),
  /** The pictures of the clip that show the group. */
  pictures: z.array(z.string().length(64)),
});
export type ClipMatchGroup = z.infer<typeof groupSchema>;

export const nativeClipMatchSchema = z.strictObject({
  /** The clip that is matched: the one in review, or the approved one. */
  source: clipTargetSchema,
  /** Of everything a save would write. */
  sha256: z.string().length(64),
  track: clipTrackSchema,
  pictures: z.array(z.string().length(64)).min(1),
  groups: z.array(groupSchema),
  /** The color groups the approved directions have too. */
  matching: z.array(colorFamilySchema),
  /** Whether another Local Seed can give another result. */
  seedMatters: z.boolean(),
  /** The approved directions the colors come from. */
  references: z.array(
    z.strictObject({
      facing: facingSchema,
      assetId: z.uuid(),
      revisionId: z.uuid(),
    })
  ),
  /** Measured on the recolored pictures. */
  checks: z.strictObject({
    shape: z.boolean(),
    transparency: z.boolean(),
    references: z.boolean(),
  }),
});

const pngUrl = z.string().startsWith("data:image/png;base64,");
export const clipMatchSchema = nativeClipMatchSchema.extend({
  pictures: z
    .array(
      z.strictObject({
        /** As the frames of the track name it. */
        name: z.string().length(64),
        now: pngUrl,
        after: pngUrl,
      })
    )
    .min(1),
});
export type ClipMatch = z.infer<typeof clipMatchSchema>;

export const savedClipMatchSchema = z.strictObject({
  jobId: z.uuid(),
  resultId: z.uuid(),
});
export type SavedClipMatch = z.infer<typeof savedClipMatchSchema>;
