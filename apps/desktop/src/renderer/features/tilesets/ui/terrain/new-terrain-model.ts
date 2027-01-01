import type { TerrainSourceRef } from "@gameartcraft/contracts";

import type { Check } from "../components/inspector-parts";
import { activeRevision } from "../tileset-data";
import type { SeenResult } from "../tileset-data";
import { fitName } from "../tileset-draft";
import type { TilesetEntry } from "../tileset-entries";
import type { Picture, TileAtlas, TilesetDraft } from "../tileset-models";
import { counted, sizeText } from "../tileset-text";
import { textureFile } from "./terrain-models";
import type {
  GeneratedTileset,
  TerrainPlan,
  TerrainTexture,
} from "./terrain-models";

/** An approved texture in the On top and Below lists. */
export interface ListedTexture extends TerrainTexture {
  /** Of its tileset. */
  id: string;
  resultId: string;
  sideways: boolean;
  /** A newer version of it waits for review. */
  newer: boolean;
}

/** A texture that has no approved candidate yet. */
export interface WaitingTexture {
  id: string;
  name: string;
  count: number;
}

/** The two textures the user picked, or the first two that fit. */
export interface PickedTextures {
  upper?: ListedTexture;
  lower?: ListedTexture;
}

/** One picked texture as the core read it. */
export type SeenTexture = Extract<SeenResult, { kind: "texture" }>;

export type TerrainPreview =
  | { state: "none" }
  | { state: "loading" }
  | { state: "failed"; reason: string; changed: boolean }
  | { state: "ready"; atlas: TileAtlas };

export type TerrainMisfit = "size" | "art" | "repeats";

export interface NewTerrainModel extends PickedTextures {
  list: "loading" | "failed" | "ready";
  textures: readonly ListedTexture[];
  waiting: readonly WaitingTexture[];
  /** Small pictures by texture ID. */
  covers: ReadonlyMap<string, string>;
  pictures: { upper?: Picture; lower?: Picture };
  checks: readonly Check[];
  misfit?: TerrainMisfit;
  fixes?: TerrainFixes;
  /** Why it can't be built now. */
  blocked?: string;
  plan?: TerrainPlan;
  preview: TerrainPreview;
  /** The way to a smaller version of a texture. `unread` says why the picked
   * textures could not be read. */
  resize: { pending: boolean; error?: string; unread?: string };
}

export const terrainRef = ({
  revision,
  sha256,
}: TerrainSourceRef): TerrainSourceRef => ({ revision, sha256 });

export function listedTextures(
  tilesets: readonly GeneratedTileset[]
): ListedTexture[] {
  return tilesets.flatMap(({ content, ...tileset }) => {
    const active = activeRevision(tileset);
    if (content.kind !== "texture" || active === undefined) {
      return [];
    }
    const { result, revision, name } = active;
    return [
      {
        id: tileset.id,
        resultId: result.resultId,
        name,
        path: result.imagePath,
        // The PNG of a texture is one tile, also after it was made smaller.
        tileSize: result.width,
        artType: tileset.artType,
        revision,
        sha256: result.sha256,
        sideways: content.repeats === "sideways",
        newer: tileset.candidates.length > 0,
      },
    ];
  });
}

export function waitingTextures(
  entries: readonly TilesetEntry[]
): WaitingTexture[] {
  return entries.flatMap(({ id, name, content, revision, slots }) => {
    const count = slots.filter(
      ({ head, working }) => head !== undefined && !working
    ).length;
    return content.kind === "texture" && revision === undefined && count > 0
      ? [{ id, name, count }]
      : [];
  });
}

export const fits = (one: ListedTexture, other: ListedTexture) =>
  one.id !== other.id &&
  one.tileSize === other.tileSize &&
  one.artType === other.artType &&
  !one.sideways &&
  !other.sideways;

/** Until the user picks, the form starts with a pair that fits. */
export function pickedTextures(
  textures: readonly ListedTexture[],
  draft: TilesetDraft["terrain"]
): PickedTextures {
  const byId = (id: string) => textures.find((texture) => texture.id === id);
  const other = (texture: ListedTexture | undefined) =>
    texture &&
    (textures.find((item) => fits(texture, item)) ??
      textures.find(({ id }) => id !== texture.id));
  const chosen = byId(draft.lower);
  const upper =
    byId(draft.upper) ??
    (chosen
      ? other(chosen)
      : (textures.find((texture) =>
          textures.some((item) => fits(texture, item))
        ) ?? textures[0]));
  return { upper, lower: chosen ?? other(upper) };
}

/** Picking the texture of the other side trades the two places. */
export function pickTexture(
  { upper, lower }: PickedTextures,
  side: "upper" | "lower",
  id: string
): TilesetDraft["terrain"] {
  const now = { upper: upper?.id ?? "", lower: lower?.id ?? "" };
  const across = side === "upper" ? "lower" : "upper";
  return {
    ...now,
    ...(now[across] === id && { [across]: now[side] }),
    [side]: id,
  };
}

const artName = { pixelArt: "Pixel art", hd: "HD" } as const;

const jumps = (seen: SeenTexture | undefined) =>
  seen &&
  seen.seams.leftToRight.prepared + (seen.seams.topToBottom?.prepared ?? 0);

function repeatCheck(
  textures: readonly ListedTexture[],
  seen: readonly (SeenTexture | undefined)[]
): Pick<Check, "state" | "detail"> {
  if (textures.some(({ sideways }) => sideways)) {
    return { state: "fail", detail: "Sideways only" };
  }
  const pixels = seen.map(jumps);
  const jumping = pixels.reduce<number>((sum, count) => sum + (count ?? 0), 0);
  if (jumping > 0) {
    return { state: "fail", detail: `${counted(jumping, "pixel")} off` };
  }
  if (seen.some((texture) => texture?.terrainEligible === false)) {
    return { state: "fail", detail: "Needs an opaque, repeating texture" };
  }
  return pixels.includes(undefined)
    ? { state: "wait", detail: "Checking…" }
    : { state: "pass", detail: "Yes" };
}

/** The four rules for a pair. The list holds approved textures only. */
export function terrainChecks(
  { upper, lower }: PickedTextures,
  seen: readonly (SeenTexture | undefined)[]
): { checks: Check[]; misfit?: TerrainMisfit } {
  const labels = [
    "Both approved",
    "Same tile size",
    "Same art type",
    "Repeat on every side",
  ] as const;
  if (upper === undefined || lower === undefined) {
    return {
      checks: labels.map((label) => ({ label, state: "wait", detail: "–" })),
    };
  }
  const sameSize = upper.tileSize === lower.tileSize;
  const sameArt = upper.artType === lower.artType;
  const repeats = repeatCheck([upper, lower], seen);
  let misfit: TerrainMisfit | undefined;
  if (!sameSize) {
    misfit = "size";
  } else if (!sameArt) {
    misfit = "art";
  } else if (repeats.state === "fail") {
    misfit = "repeats";
  }
  return {
    misfit,
    checks: [
      { label: labels[0], state: "pass", detail: "Yes" },
      {
        label: labels[1],
        state: sameSize ? "pass" : "fail",
        detail: sameSize
          ? tileText(upper.tileSize)
          : `${upper.tileSize} and ${lower.tileSize}`,
      },
      {
        label: labels[2],
        state: sameArt ? "pass" : "fail",
        detail: sameArt
          ? artName[upper.artType]
          : `${artName[upper.artType]} and ${artName[lower.artType]}`,
      },
      { label: labels[3], ...repeats },
    ],
  };
}

export const misfitReasons: Record<TerrainMisfit, string> = {
  size: "Use two textures with the same tile size first.",
  art: "Use two textures of the same art type first.",
  repeats: "Use two textures that repeat on every side first.",
};

export const tileText = (size: number) =>
  sizeText({ width: size, height: size });

export const fileText = ({ name, tileSize }: TerrainTexture) =>
  `${textureFile(name)} · ${tileText(tileSize)}`;

/** A name inside a sentence: "Grass" is "grass", "HD moss" stays. */
export const inSentence = (name: string) =>
  /^\p{Lu}(?!\p{Lu})/u.test(name)
    ? `${name.charAt(0).toLocaleLowerCase("en")}${name.slice(1)}`
    : name;

export const terrainName = (upper: TerrainTexture, lower: TerrainTexture) =>
  fitName(`${upper.name} on ${inSentence(lower.name)}`);

export interface TerrainFixes {
  /** An approved texture that fits one of the two. */
  pick?: {
    title: string;
    use: ListedTexture;
    keep: ListedTexture;
    side: "upper" | "lower";
  };
  /** The larger texture, cut again at the size of the smaller one. */
  resize?: { texture: ListedTexture; tileSize: number };
}

function pickTitle(
  misfit: TerrainMisfit,
  { tileSize, artType }: ListedTexture
) {
  if (misfit === "size") {
    return `Pick a ${tileText(tileSize)} texture`;
  }
  if (misfit === "art") {
    return artType === "hd" ? "Pick an HD texture" : "Pick a pixel art texture";
  }
  return "Pick a texture that repeats on every side";
}

export function terrainFixes(
  misfit: TerrainMisfit,
  upper: ListedTexture,
  lower: ListedTexture,
  textures: readonly ListedTexture[],
  eligible: ReadonlySet<string>
): TerrainFixes {
  const upperIsLarger = upper.tileSize > lower.tileSize;
  const [small, large] = upperIsLarger ? [lower, upper] : [upper, lower];
  const picks = [small, large].flatMap((keep) => {
    const use = textures.find(
      (texture) =>
        texture.id !== upper.id &&
        texture.id !== lower.id &&
        eligible.has(keep.id) &&
        eligible.has(texture.id) &&
        fits(keep, texture)
    );
    return use === undefined
      ? []
      : [
          {
            title: pickTitle(misfit, keep),
            use,
            keep,
            side: keep === upper ? ("lower" as const) : ("upper" as const),
          },
        ];
  });
  const resizable =
    misfit === "size" &&
    upper.artType === lower.artType &&
    !upper.sideways &&
    !lower.sideways;
  return {
    pick: picks[0],
    resize: resizable
      ? { texture: large, tileSize: small.tileSize }
      : undefined,
  };
}
