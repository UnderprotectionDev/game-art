import { motionClipOptions, motionReplacement } from "@gameartcraft/contracts";
import type {
  ClipTarget,
  GenerationJob,
  Project,
} from "@gameartcraft/contracts";

import { isRevisionEntry } from "../../../candidates/ui/import-session";
import { jobTitle, slotCandidate } from "../../../jobs/ui/job-view-model";
import { clipDisplayName } from "../motion-presets";

/** The most clips one comparison holds. */
const most = 3;

interface FinishedClip {
  jobId: string;
  resultId: string;
  motion: string;
  /** The character; a Revision stands for itself when its record is gone. */
  character: string;
}

/** Finished clips of the same character and motion, `open` first. Empty when
 * there is nothing to compare it with. */
export function comparableClips(
  open: { jobId: string; resultId: string },
  listing: readonly GenerationJob[],
  records: Project["generationRecords"] = []
): ClipTarget[] {
  const assets = new Map(
    records
      .filter(isRevisionEntry)
      .map(({ approvedRevision: { revisionId, assetId } }) => [
        revisionId,
        assetId,
      ])
  );
  const character = (revisionId: string) =>
    assets.get(revisionId) ?? revisionId;
  const drawn = listing.flatMap((job): FinishedClip[] => {
    const { motion, referenceRevisionId } = job.request;
    if (
      motion === undefined ||
      motionReplacement(motion) !== undefined ||
      referenceRevisionId === undefined
    ) {
      return [];
    }
    return job.slots.flatMap((slot) => {
      const candidate = slotCandidate(slot);
      return slot.status === "succeeded" && candidate !== undefined
        ? [
            {
              jobId: job.id,
              resultId: candidate.resultId,
              motion: motionClipOptions(motion)?.name ?? jobTitle(job),
              character: character(referenceRevisionId),
            },
          ]
        : [];
    });
  });
  const saved = records.flatMap(({ resultId, clip }): FinishedClip[] =>
    clip?.referenceRevisionId === undefined
      ? []
      : [
          {
            jobId: clip.jobId,
            resultId,
            motion: clipDisplayName(clip.title),
            character: character(clip.referenceRevisionId),
          },
        ]
  );
  const known = new Map(
    [...saved, ...drawn].map((clip) => [clip.resultId, clip])
  );
  const opened = known.get(open.resultId);
  if (opened === undefined) {
    return [];
  }
  const others = [...known.values()].filter(
    (clip) =>
      clip !== opened &&
      clip.motion.toLowerCase() === opened.motion.toLowerCase() &&
      clip.character === opened.character
  );
  return others.length === 0
    ? []
    : [opened, ...others]
        .slice(0, most)
        .map(({ jobId, resultId }) => ({ kind: "candidate", jobId, resultId }));
}
