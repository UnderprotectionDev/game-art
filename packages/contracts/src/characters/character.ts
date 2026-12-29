import { oc } from "@orpc/contract";
import { z } from "zod";

import { projectAssetsInputSchema } from "../assets/import-png";
import { trimUnicodeWhitespace } from "../text";

export const MAX_CHARACTER_LINKS = 64;
export const CHARACTER_NOTE_MAX_LENGTH = 48;

/** What a linked Asset is to the character. */
const characterLinkKindSchema = z.enum([
  "view",
  "pose",
  "portrait",
  "equipment",
]);
export type CharacterLinkKind = z.infer<typeof characterLinkKindSchema>;

const characterLinkSchema = z.strictObject({
  /** The linked Asset. It keeps its own Revisions. */
  assetId: z.uuid(),
  kind: characterLinkKindSchema,
  /** Where the character holds it or what it is for: "Right hand". */
  note: z
    .string()
    .overwrite(trimUnicodeWhitespace)
    .min(1)
    .max(CHARACTER_NOTE_MAX_LENGTH)
    .refine((value) => !/\p{Cc}/u.test(value))
    .optional(),
});
export type CharacterLink = z.infer<typeof characterLinkSchema>;

const characterCardSchema = z.strictObject({
  /** The Asset the character is. An Asset without links has no card file. */
  assetId: z.uuid(),
  links: z.array(characterLinkSchema).max(MAX_CHARACTER_LINKS),
  /** The subject and linked Assets whose Revisions can originate animations. */
  animationSourceAssetIds: z.array(z.uuid()).max(MAX_CHARACTER_LINKS + 1),
});
export type CharacterCard = z.infer<typeof characterCardSchema>;

const characterCardsSchema = z.strictObject({
  cards: z.array(characterCardSchema),
  /** Characters whose card file can't be read. The file stays as it is. */
  damaged: z.array(z.uuid()),
});
export type CharacterCards = z.infer<typeof characterCardsSchema>;

/** Adds the link, or replaces the one this character has to the same Asset. */
export const linkCharacterAssetInputSchema = projectAssetsInputSchema.extend({
  assetId: z.uuid(),
  link: characterLinkSchema,
});
export type LinkCharacterAssetInput = z.infer<
  typeof linkCharacterAssetInputSchema
>;

export const unlinkCharacterAssetInputSchema = projectAssetsInputSchema.extend({
  assetId: z.uuid(),
  linkedAssetId: z.uuid(),
});
export type UnlinkCharacterAssetInput = z.infer<
  typeof unlinkCharacterAssetInputSchema
>;

export const characterErrors = {
  PROJECT_REQUIRED: {
    message: "Open the project before changing a character.",
  },
  RECORD_INVALID: { message: "Could not validate the saved approval records." },
  ASSET_REQUIRED: { message: "Choose an approved Asset." },
  LINK_INVALID: { message: "This Asset can't be linked that way." },
  CARD_FULL: { message: "This character has all the Assets it can hold." },
  CARD_UNREADABLE: {
    message: "The saved character card can't be read. Its file is kept.",
  },
  WRITE_FAILED: {
    message:
      "Could not save the character card. Check the project folder and retry.",
  },
};
const characterErrorResult = z.strictObject({
  Err: z.enum([
    "PROJECT_REQUIRED",
    "RECORD_INVALID",
    "ASSET_REQUIRED",
    "LINK_INVALID",
    "CARD_FULL",
    "CARD_UNREADABLE",
    "WRITE_FAILED",
  ]),
});
export const characterCardsResultSchema = z.union([
  z.strictObject({ Ok: characterCardsSchema }),
  characterErrorResult,
]);
export type CharacterCardsResult = z.infer<typeof characterCardsResultSchema>;
export const characterCardResultSchema = z.union([
  z.strictObject({ Ok: characterCardSchema }),
  characterErrorResult,
]);
export type CharacterCardResult = z.infer<typeof characterCardResultSchema>;

export const charactersContract = {
  list: oc
    .errors(characterErrors)
    .input(projectAssetsInputSchema)
    .output(characterCardsSchema),
  link: oc
    .errors(characterErrors)
    .input(linkCharacterAssetInputSchema)
    .output(characterCardSchema),
  unlink: oc
    .errors(characterErrors)
    .input(unlinkCharacterAssetInputSchema)
    .output(characterCardSchema),
};
