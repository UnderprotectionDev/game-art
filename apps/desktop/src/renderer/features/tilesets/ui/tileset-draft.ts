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

const draftTexts = ({ kind, platform, texture }: TilesetDraft) =>
  kind === "platform"
    ? ([
        ["surface", platform.surface],
        ["inside", platform.inside],
      ] as const)
    : ([["ground", texture.ground]] as const);

/** The first thing the draft still needs before Generate turns on. */
export function draftProblem(draft: TilesetDraft) {
  for (const [name, text] of draftTexts(draft)) {
    const { length } = plainWords(text);
    if (length === 0) {
      return `Describe the ${name} to turn on Generate.`;
    }
    if (length > TILESET_TEXT_MAX_LENGTH) {
      return `Shorten the ${name} to ${TILESET_TEXT_MAX_LENGTH.toLocaleString("en-US")} characters.`;
    }
  }
  return draftTileEdge(draft.output) === null
    ? `Enter a tile size from ${TILE_SIZE_MIN} to ${maxTileEdge(draft.output.artType)}.`
    : undefined;
}

function draftContent({
  kind,
  platform,
  texture,
}: TilesetDraft): TilesetContent {
  return kind === "platform"
    ? {
        kind,
        surface: plainWords(platform.surface),
        inside: plainWords(platform.inside),
        set: buildTiles[platform.build],
      }
    : {
        kind,
        description: plainWords(texture.ground),
        repeats: texture.repeats === "every" ? "everySide" : "sideways",
      };
}

/** As much of a phrase as an Asset name can hold, cut after a whole word. */
function fitName(phrase: string) {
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
  const [[, text]] = draftTexts(draft);
  return plainWords(text) === "" ? null : tilesetName(draftContent(draft));
}

/** The request the draft sends. Callers check `draftProblem` first. */
export function draftJob(
  draft: TilesetDraft,
  styleProfileId?: string
): Omit<StartJob, "projectId" | "requestId"> | null {
  const edge = draftTileEdge(draft.output);
  if (edge === null || draftProblem(draft) !== undefined) {
    return null;
  }
  const content = draftContent(draft);
  return {
    prompt: tilesetPrompt(content),
    candidateCount: draft.output.candidates,
    settings: {
      artType: draft.output.artType,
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
}: {
  profile: StyleProfile | null;
  palettes: readonly Palette[];
  records: Project["generationRecords"];
  artType: TilesetDraft["output"]["artType"];
}): StyleOption[] {
  const none = { id: "", label: "No style" };
  if (profile?.artType !== artType) {
    return [none];
  }
  const { reference, paletteLock } = profile;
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
