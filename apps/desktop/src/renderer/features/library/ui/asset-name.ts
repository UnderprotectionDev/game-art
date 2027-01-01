import {
  ASSET_NAME_MAX_LENGTH,
  assetNameSchema,
  trimUnicodeWhitespace,
} from "@gameartcraft/contracts";
import type { Project } from "@gameartcraft/contracts";

type RevisionEntry = Pick<Project["generationRecords"][number], "assetName"> & {
  approvedRevision: { assetId: string };
};

/** The Asset's saved name, or its short ID for Assets approved before names. */
export function assetDisplayName({
  assetName,
  approvedRevision,
}: RevisionEntry) {
  return assetName ?? `Asset ${approvedRevision.assetId.slice(0, 8)}`;
}

/** Why this text cannot name an Asset, or null when it can. */
export function nameProblem(name: string) {
  if (assetNameSchema.safeParse(name).success) {
    return null;
  }
  return trimUnicodeWhitespace(name) === ""
    ? "Enter an Asset name."
    : `Use at most ${ASSET_NAME_MAX_LENGTH} characters without control characters.`;
}

const SUGGESTED_NAME_LENGTH = 32;

/** A name to start from: the first part of a description, in whole words.
 * Files and animations in Godot are called after it. */
export function suggestedName(text: string) {
  const [part = ""] = text.split(/\n|[,.:;](?=\s|$)/u);
  const words = part.trim().split(/\s+/u);
  let name = words[0] ?? "";
  for (const word of words.slice(1)) {
    if (name.length + word.length + 1 > SUGGESTED_NAME_LENGTH) {
      break;
    }
    name += ` ${word}`;
  }
  return name === "" ? text : name;
}

/** What is left of a name on a shelf whose title already says its start:
 * "Knight, east view" on the shelf "Knight · Views" is "East view". */
export function nameOnShelf(
  name: string,
  said: string | readonly string[] | undefined
) {
  const prefixes = typeof said === "string" ? [said] : (said ?? []);
  const prefix = prefixes.find((start) => name.startsWith(start));
  const rest = prefix === undefined ? "" : name.slice(prefix.length).trim();
  return rest === "" ? name : rest.charAt(0).toUpperCase() + rest.slice(1);
}

const LABEL_MAX_WIDTH = 132;
// Average 12px label glyph width, rounded up so the budget stays inside.
const LABEL_CHAR_WIDTH = 7.5;
const LABEL_MIN_CHARS = 8;

export function graphemes(text: string) {
  return Array.from(
    new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
    ({ segment }) => segment
  );
}

/** Characters that fit one shelf label line for a tile of the given width. */
export function labelBudget(tileWidth = LABEL_MAX_WIDTH, chip = false) {
  const width = Math.min(LABEL_MAX_WIDTH, tileWidth) - (chip ? 24 : 0);
  return Math.max(LABEL_MIN_CHARS, Math.floor(width / LABEL_CHAR_WIDTH));
}

const isSpace = (part: string | undefined) => part?.trim() === "";

/** One or two letters left of a cut word say nothing: "Hawk S…" reads better
 * as "Hawk…". `inner` faces the cut, `next` is the first part cut away. */
function dropStub(inner: string[], next: string | undefined) {
  const stub = inner.findIndex(isSpace);
  return isSpace(next) || stub === -1 || stub > 2 ? inner : inner.slice(stub);
}

/**
 * Shortens a name in the middle so the distinguishing end stays visible:
 * "Blue Shield Knight 3" becomes "Blue Shi…Knight 3".
 */
export function middleEllipsis(name: string, budget: number) {
  const parts = graphemes(name);
  if (parts.length <= budget) {
    return name;
  }
  const kept = Math.max(2, budget - 1);
  const tailStart = parts.length - Math.ceil(kept / 2);
  const headEnd = kept - Math.ceil(kept / 2);
  const head = dropStub(parts.slice(0, headEnd).toReversed(), parts[headEnd])
    .toReversed()
    .join("");
  const tail = dropStub(parts.slice(tailStart), parts[tailStart - 1]).join("");
  return `${head.trimEnd()}…${tail.trimStart()}`;
}
