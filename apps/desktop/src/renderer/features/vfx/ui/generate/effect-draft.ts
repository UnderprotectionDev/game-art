import {
  trimUnicodeWhitespace,
  VFX_PART_LIMIT,
  vfxTargetSizes,
} from "@gameartcraft/contracts";
import type {
  GenerationJob,
  ReferenceSet,
  ReferenceSetItem,
  StartJob,
  VfxIntent,
  VfxPartRole,
  VfxSendPreviewInput,
} from "@gameartcraft/contracts";

/** A picked part and the set its role is saved in. */
interface DraftPart {
  resultId: string;
  role: VfxPartRole;
  /** Unknown for a part that came back with an earlier request. */
  setId?: string;
}

export interface EffectDraft extends Omit<VfxIntent, "parts"> {
  mode: "text" | "reference";
  prompt: string;
  /** Kept while Text only is on. */
  parts: DraftPart[];
  size: VfxSendPreviewInput["targetSize"];
  count: number;
  /** The set on the shelf; the project's first one until the user picks. */
  setId?: string;
}

export const defaultDraft: EffectDraft = {
  mode: "text",
  prompt: "",
  effect: "aura",
  plays: "loop",
  frames: 8,
  parts: [],
  size: 96,
  count: 3,
};

/** The words and settings of an earlier job, to ask for it again. */
export function earlierDraft({ request }: GenerationJob): EffectDraft {
  const { vfx } = request;
  const side = request.settings?.targetSize?.width;
  return {
    ...defaultDraft,
    ...vfx,
    mode: vfx && vfx.parts.length > 0 ? "reference" : "text",
    prompt: request.prompt,
    size: vfxTargetSizes.find((size) => size === side) ?? defaultDraft.size,
    count: request.candidateCount,
  };
}

const roleOrder: readonly VfxPartRole[] = ["glow", "ring", "sparks", "smoke"];

/** A set made for effects comes before the others. */
export function shelfSet(sets: readonly ReferenceSet[], setId?: string) {
  return setId === undefined
    ? (sets.find(({ items }) => items.some(({ part }) => part)) ?? sets[0])
    : sets.find(({ id }) => id === setId);
}

/** Null when three other parts are picked already. */
export function withPart(
  parts: readonly DraftPart[],
  setId: string,
  { resultId, part }: ReferenceSetItem
) {
  if (parts.some((picked) => picked.resultId === resultId)) {
    return [...parts];
  }
  if (parts.length >= VFX_PART_LIMIT) {
    return null;
  }
  const free = roleOrder.find((role) =>
    parts.every((picked) => picked.role !== role)
  );
  return [...parts, { resultId, role: part ?? free ?? "glow", setId }];
}

/** The parts the next request joins. */
export function sentParts({ mode, parts }: EffectDraft) {
  return mode === "reference" ? parts : [];
}

function effectIntent(draft: EffectDraft): VfxIntent {
  const { effect, plays, frames } = draft;
  return {
    effect,
    plays,
    frames,
    parts: sentParts(draft).map(({ resultId, role }) => ({ resultId, role })),
  };
}

export function previewInput(
  projectId: string,
  draft: EffectDraft
): VfxSendPreviewInput {
  return {
    projectId,
    prompt: trimUnicodeWhitespace(draft.prompt),
    targetSize: draft.size,
    vfx: effectIntent(draft),
  };
}

export function effectRequest(
  projectId: string,
  draft: EffectDraft
): Omit<StartJob, "requestId"> {
  return {
    projectId,
    prompt: trimUnicodeWhitespace(draft.prompt),
    candidateCount: draft.count,
    settings: {
      artType: "pixelArt",
      grid: "none",
      targetSize: { width: draft.size, height: draft.size },
      transparentBackground: true,
    },
    vfx: effectIntent(draft),
  };
}

export const partCount = ["No parts", "One part", "Two parts", "Three parts"];
