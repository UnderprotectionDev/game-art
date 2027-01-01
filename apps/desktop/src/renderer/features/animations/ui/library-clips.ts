import type {
  ClipAsset,
  ClipTarget,
  GenerationJob,
  Project,
} from "@gameartcraft/contracts";

import { clipDisplayName } from "./motion-presets";

/** A clip as the Library lists it: approved, or still waiting for it. */
export interface LibraryClip {
  /** Names the tile: the Asset, or the generated result without one. */
  id: string;
  name: string;
  /** Effects are drawn without a character. */
  kind: "animation" | "effect";
  target: ClipTarget;
  asset?: ClipAsset;
  /** The character Revision it is drawn from. */
  referenceRevisionId?: string;
  /** Its character, where nothing around the tile says it. */
  character?: string;
  /** The review this clip waits in. */
  waiting?: { jobId: string; resultId: string };
}

const clipKind = (referenceRevisionId: string | undefined) =>
  referenceRevisionId === undefined ? "effect" : "animation";

export function libraryClips(
  assets: readonly ClipAsset[] | undefined,
  records: Project["generationRecords"],
  setAside: ReadonlySet<string> | undefined
): { approved: LibraryClip[]; waiting: LibraryClip[] } {
  // Until the list is there, nothing tells an approved clip from a new one.
  if (assets === undefined) {
    return { approved: [], waiting: [] };
  }
  const settled = new Set(
    assets.flatMap(({ origin, approvedResultIds }) => [
      origin.resultId,
      ...approvedResultIds,
    ])
  );
  return {
    approved: assets.map((asset) => ({
      id: asset.assetId,
      name: clipDisplayName(asset.name),
      kind: clipKind(asset.origin.referenceRevisionId),
      target: { kind: "asset", assetId: asset.assetId },
      asset,
      referenceRevisionId: asset.origin.referenceRevisionId,
    })),
    waiting: records.flatMap(({ resultId, clip }) =>
      clip === undefined ||
      settled.has(resultId) ||
      setAside?.has(resultId) === true
        ? []
        : [
            {
              id: resultId,
              name: clipDisplayName(clip.title),
              kind: clipKind(clip.referenceRevisionId),
              target: { kind: "candidate", jobId: clip.jobId, resultId },
              referenceRevisionId: clip.referenceRevisionId,
              waiting: { jobId: clip.jobId, resultId },
            },
          ]
    ),
  };
}

/** The Sources that are poses of a clip. They are reviewed as the clip they
 * became, so the Library does not offer them as single images. */
export function clipSources(
  records: Project["generationRecords"],
  jobs: readonly GenerationJob[] | undefined
): ReadonlySet<string> {
  return new Set([
    ...records.flatMap(({ clip, sourceId }) => (clip ? [sourceId] : [])),
    ...(jobs ?? []).flatMap((job) =>
      job.request.motion === undefined
        ? []
        : job.slots.flatMap(({ attempts }) =>
            attempts.flatMap(({ candidate }) => candidate?.sourceId ?? [])
          )
    ),
  ]);
}
