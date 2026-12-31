import type { ClipDocument, Project } from "@gameartcraft/contracts";

import { shortId } from "../../../editor/ui/workspace/editor-env";
import { clipReference } from "../clip-reference";
import { clipDisplayName } from "../motion-presets";

/** How this clip and its states are called on screen. */
export interface ClipNames {
  /** The character, as its approved Asset is named. An effect has none. */
  character: string;
  clip: string;
  /** "Warden · Walk" */
  title: string;
  /** What changes are counted from: "R1", or "C-211" before approval. */
  base: string;
  /** The generated clip it came from: "C-211". */
  candidate: string;
  /** The lane and chip of the state before the active one: "R1". */
  previous?: string;
  /** What the next approval makes: "R2". */
  next: string;
  /** "A-08" once approved. */
  asset?: string;
}

export function clipNames(
  { name: saved, origin, base, previous, target }: ClipDocument,
  records: Project["generationRecords"] | undefined
): ClipNames {
  const character =
    origin.referenceRevisionId === undefined
      ? "Effect"
      : (clipReference(records, origin.referenceRevisionId)?.name ??
        "Character");
  const name = clipDisplayName(saved);
  const number = base.revision?.number;
  const candidate = shortId("C", origin.resultId);
  return {
    character,
    clip: name,
    title: `${character} · ${name}`,
    base: number === undefined ? candidate : `R${number}`,
    candidate,
    previous: previous?.revision ? `R${previous.revision.number}` : undefined,
    next: `R${(number ?? 0) + 1}`,
    asset: target.kind === "asset" ? shortId("A", target.assetId) : undefined,
  };
}
