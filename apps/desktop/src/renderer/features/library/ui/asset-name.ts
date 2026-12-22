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
  const tail = Math.ceil(kept / 2);
  const head = kept - tail;
  return `${parts.slice(0, head).join("").trimEnd()}…${parts
    .slice(parts.length - tail)
    .join("")
    .trimStart()}`;
}
