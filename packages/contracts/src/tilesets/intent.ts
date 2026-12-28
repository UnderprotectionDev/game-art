import { z } from "zod";

import { trimUnicodeWhitespace } from "../text";

export const TILE_SIZE_MIN = 16;
export const TILE_SIZE_MAX = 512;
export const TILESET_TEXT_MAX_LENGTH = 2000;

const words = z
  .string()
  .overwrite(trimUnicodeWhitespace)
  .min(1)
  .max(TILESET_TEXT_MAX_LENGTH)
  .refine((text) => !/\p{Cc}/u.test(text), "No control characters");

/** 23 tiles need ground two tiles thick; 47 also draw one-tile pieces. */
export const platformSetSchema = z.literal([23, 47]);
export const textureRepeatsSchema = z.enum(["everySide", "sideways"]);

export const tilesetContentSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("platform"),
    surface: words,
    inside: words,
    set: platformSetSchema,
  }),
  z.strictObject({
    kind: z.literal("texture"),
    description: words,
    repeats: textureRepeatsSchema,
  }),
]);
export type TilesetContent = z.infer<typeof tilesetContentSchema>;

export const tilesetIntentSchema = z.strictObject({
  /** Suggested when the set is approved. The same rules as an Asset name. */
  name: words.max(80),
  content: tilesetContentSchema,
  /** A new request for one candidate of a tileset already in the project. */
  replaces: z
    .strictObject({ tilesetId: z.uuid(), slotId: z.uuid() })
    .optional(),
});
export type TilesetIntent = z.infer<typeof tilesetIntentSchema>;

/** What a tileset request saves as its prompt. The core refuses any other
 * text, so the saved words and the saved request can't disagree. */
export function tilesetPrompt(content: TilesetContent) {
  return content.kind === "platform"
    ? `Surface: ${content.surface}\nInside: ${content.inside}`
    : content.description;
}
