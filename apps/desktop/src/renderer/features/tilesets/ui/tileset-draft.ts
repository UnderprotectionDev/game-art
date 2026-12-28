import {
  ASSET_NAME_MAX_LENGTH,
  maxPixelGridTargetEdge,
  TILE_SIZE_MAX,
  TILE_SIZE_MIN,
  TILESET_TEXT_MAX_LENGTH,
  tilesetPrompt,
} from "@gameartcraft/contracts";
import type {
  Palette,
  Project,
  StartJob,
  StyleProfile,
  TilesetContent,
} from "@gameartcraft/contracts";
import { z } from "zod";

import { graphemes } from "../../library/ui/asset-name";
import {
  isProfileReferenceApproved,
  referenceDisplayName,
} from "../../styles/ui/profile-reference";
import { buildTiles } from "./tileset-models";
import type { StyleOption, TilesetDraft } from "./tileset-models";
import { kindLabels } from "./tileset-text";

export const newDraft: TilesetDraft = {
  kind: "platform",
  platform: { surface: "", inside: "", build: "hills" },
  texture: { ground: "", repeats: "every" },
  terrain: { upper: "", lower: "" },
  output: {
    tileSize: "64",
    customSize: "48",
    artType: "pixelArt",
    styleId: "",
    candidates: 4,
  },
};

/** The request takes one line of plain words. */
const plainWords = (text: string) =>
  text.replaceAll(/[\s\p{Cc}]+/gu, " ").trim();

const maxTileEdge = (artType: TilesetDraft["output"]["artType"]) =>
  artType === "hd" ? TILE_SIZE_MAX : maxPixelGridTargetEdge;

/** The edge of one tile in pixels, or null while the typed size can't be used. */
export function draftTileEdge({
  tileSize,
  customSize,
  artType,
}: TilesetDraft["output"]) {
  const typed = tileSize === "custom" ? customSize.trim() : tileSize;
  const edge = Number(typed);
  return /^\d+$/u.test(typed) &&
    edge >= TILE_SIZE_MIN &&
    edge <= maxTileEdge(artType)
    ? edge
    : null;
}

const describedWords = (name: string) =>
  z
    .string()
    .transform(plainWords)
    .pipe(
      z
        .string()
        .min(1, `Describe the ${name} to turn on Generate.`)
        .max(
          TILESET_TEXT_MAX_LENGTH,
          `Shorten the ${name} to ${TILESET_TEXT_MAX_LENGTH.toLocaleString("en-US")} characters.`
        )
    );
const outputSchema = z
  .custom<TilesetDraft["output"]>()
  .transform((output, context) => {
    const edge = draftTileEdge(output);
    if (edge === null) {
      context.addIssue(
        `Enter a tile size from ${TILE_SIZE_MIN} to ${maxTileEdge(output.artType)}.`
      );
      return z.NEVER;
    }
    return { artType: output.artType, candidates: output.candidates, edge };
  });

/** What a draft needs before it can be sent. Only the open kind counts. A
 * terrain sends nothing; its textures decide when it can be built. */
const draftSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("platform"),
    platform: z.object({
      surface: describedWords("surface"),
      inside: describedWords("inside"),
      build: z.enum(["hills", "thin"]),
    }),
    output: outputSchema,
  }),
  z.object({
    kind: z.literal("texture"),
    texture: z.object({
      ground: describedWords("ground"),
      repeats: z.enum(["every", "sideways"]),
    }),
    output: outputSchema,
  }),
]);

/** The first thing the draft still needs before Generate turns on. */
export const draftProblem = (draft: TilesetDraft) =>
  draft.kind === "terrain"
    ? undefined
    : draftSchema.safeParse(draft).error?.issues[0]?.message;

function draftContent({
  kind,
  platform,
  texture,
}: TilesetDraft): TilesetContent {
  return kind === "texture"
    ? {
        kind,
        description: plainWords(texture.ground),
        repeats: texture.repeats === "every" ? "everySide" : "sideways",
      }
    : {
        kind: "platform",
        surface: plainWords(platform.surface),
        inside: plainWords(platform.inside),
        set: buildTiles[platform.build],
      };
}

/** As much of a phrase as an Asset name can hold, cut after a whole word. */
export function fitName(phrase: string) {
  if (phrase.length <= ASSET_NAME_MAX_LENGTH) {
    return phrase;
  }
  const space = phrase.lastIndexOf(" ", ASSET_NAME_MAX_LENGTH);
  if (space > 0) {
    return phrase.slice(0, space);
  }
  let name = "";
  for (const part of graphemes(phrase)) {
    if (name.length + part.length > ASSET_NAME_MAX_LENGTH) {
      break;
    }
    name += part;
  }
  return name;
}

function tilesetName(content: TilesetContent) {
  const text =
    content.kind === "platform" ? content.surface : content.description;
  const phrase = text
    .split(/,|\.(?:\s|\.|$)/u)
    .map((part) => part.trim())
    .find((part) => /[\p{L}\p{N}]/u.test(part));
  if (phrase === undefined) {
    return `${kindLabels[content.kind]} tileset`;
  }
  const [first = "", ...rest] = graphemes(phrase);
  return fitName(`${first.toLocaleUpperCase("en")}${rest.join("")}`);
}

/** What the draft will be called, or null while nothing is described. */
export function draftName(draft: TilesetDraft) {
  if (draft.kind === "terrain") {
    return null;
  }
  const content = draftContent(draft);
  const text =
    content.kind === "platform" ? content.surface : content.description;
  return text === "" ? null : tilesetName(content);
}

/** The request the draft sends, or null while it still needs something. */
export function draftJob(
  draft: TilesetDraft,
  styleProfileId?: string
): Omit<StartJob, "projectId" | "requestId"> | null {
  const checked = draftSchema.safeParse(draft);
  if (!checked.success) {
    return null;
  }
  const { artType, candidates, edge } = checked.data.output;
  const content = draftContent(draft);
  return {
    prompt: tilesetPrompt(content),
    candidateCount: candidates,
    settings: {
      artType,
      targetSize: { width: edge, height: edge },
      grid: "none",
      transparentBackground: draft.kind === "platform",
    },
    tileset: { name: tilesetName(content), content },
    ...(styleProfileId === undefined ? {} : { styleProfileId }),
  };
}

/** The styles a tileset of this art type can use. */
export function styleOptions({
  profile,
  palettes,
  records,
  artType,
  kind = "texture",
}: {
  kind?: TilesetDraft["kind"];
  profile: StyleProfile | null;
  palettes: readonly Palette[];
  records: Project["generationRecords"];
  artType: TilesetDraft["output"]["artType"];
}): StyleOption[] {
  const none = { id: "", label: "No style" };
  if (profile?.artType !== artType) {
    return [none];
  }
  const { paletteLock } = profile;
  const reference = kind === "platform" ? null : profile.reference;
  const palette = palettes.find(({ id }) => id === profile.paletteId);
  const approved =
    reference === null
      ? undefined
      : records.find(
          ({ approvedRevision }) =>
            approvedRevision?.revisionId === reference.revisionId
        );
  let problem: string | undefined;
  if (profile.paletteId !== null && palette === undefined) {
    problem =
      "This style's palette can't be read. Check it in Style, or choose No style.";
  } else if (
    reference !== null &&
    !isProfileReferenceApproved(reference, records)
  ) {
    problem =
      "This style's reference picture is no longer approved. Change it in Style, or choose No style.";
  }
  const lock = paletteLock ? " locked" : "";
  return [
    {
      id: profile.id,
      label: palette
        ? `${profile.name} · ${palette.name}${lock}`
        : profile.name,
      ...(profile.rules.trim() !== "" && { rules: profile.rules }),
      ...(palette && {
        palette: `${palette.name}${paletteLock ? ", locked" : ""}`,
      }),
      ...(approved && {
        reference: referenceDisplayName(approved, profile.referenceNames),
      }),
      ...(problem !== undefined && { problem }),
    },
    none,
  ];
}
