import type { Project, StyleProfile } from "@gameartcraft/contracts";

/** A Style Profile reference is usable only while the Project still records the same approved Revision. */
export function isProfileReferenceApproved(
  reference: StyleProfile["reference"],
  records: Project["generationRecords"]
) {
  return (
    reference !== null &&
    records.some(
      ({ approvedRevision }) =>
        approvedRevision?.revisionId === reference.revisionId &&
        approvedRevision.assetId === reference.assetId &&
        approvedRevision.sourceId === reference.sourceId &&
        approvedRevision.sha256 === reference.sha256
    )
  );
}
