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
