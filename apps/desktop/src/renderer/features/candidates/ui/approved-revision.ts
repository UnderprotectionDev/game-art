import { jobErrors } from "@gameartcraft/contracts";
import type { Project } from "@gameartcraft/contracts";

export function findApprovedRevision(
  project: Project,
  candidateResultId: string
) {
  return project.generationRecords.find(
    (entry) => entry.approvedCandidateResultId === candidateResultId
  )?.approvedRevision;
}

/** Why AI edit is off for this Revision: a tileset never takes one, any other
 * waits for Codex. */
export const aiEditReason = (
  { tileset }: { tileset?: boolean },
  unavailable?: string
) =>
  tileset === true ? jobErrors.TILESET_EDIT_UNAVAILABLE.message : unavailable;
