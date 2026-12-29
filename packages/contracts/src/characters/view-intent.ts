import { z } from "zod";

import { trimUnicodeWhitespace } from "../text";

export const VIEW_SIZE_MIN = 16;
export { maxPixelGridTargetEdge as VIEW_SIZE_MAX } from "../editing/pixel-grid";

const words = z
  .string()
  .overwrite(trimUnicodeWhitespace)
  .min(1)
  .refine((text) => !/\p{Cc}/u.test(text), "No control characters");

/** Where the character looks, as seen on the screen: south faces the player. */
export const facingSchema = z.enum([
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
  "nw",
]);
export type Facing = z.infer<typeof facingSchema>;

/** Where the camera stands. It stays the same while the facing changes. */
export const cameraAngleSchema = z.enum(["side", "lowTopDown", "highTopDown"]);
export type CameraAngle = z.infer<typeof cameraAngleSchema>;

/** One item that breaks the symmetry, on the character's own left or right. */
export const carriedItemSchema = z.strictObject({
  item: words.max(24),
  held: z.enum(["hand", "arm"]),
  side: z.enum(["left", "right"]),
});
export type CarriedItem = z.infer<typeof carriedItemSchema>;

/** What every view of one character shares. */
export const viewPlanSchema = z.strictObject({
  camera: cameraAngleSchema,
  equipment: z.array(carriedItemSchema).max(4),
});
export type ViewPlan = z.infer<typeof viewPlanSchema>;

/** One request draws one facing of one approved character. */
export const viewIntentSchema = z.strictObject({
  characterAssetId: z.uuid(),
  /** Names the job and the approved view. */
  characterName: words.max(80),
  facing: facingSchema,
  plan: viewPlanSchema,
});
export type ViewIntent = z.infer<typeof viewIntentSchema>;
