import type { Project } from "@gameartcraft/contracts";

export function findApprovedRevision(
  project: Project,
  candidateResultId: string
) {
  return project.generationRecords.find(
    (entry) => entry.approvedCandidateResultId === candidateResultId
  )?.approvedRevision;
}
