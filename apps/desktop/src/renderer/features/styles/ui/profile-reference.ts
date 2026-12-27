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

export function referenceDisplayName(
  entry: Project["generationRecords"][number],
  names?: StyleProfile["referenceNames"]
) {
  const revision = entry.approvedRevision;
  const customName = revision && names?.[revision.revisionId];
  if (customName !== undefined && customName !== "") {
    return customName;
  }
  if (entry.assetName !== undefined && revision !== undefined) {
    return `${entry.assetName} · R-${revision.revisionId.slice(0, 4).toUpperCase()}`;
  }
  const parts = entry.imagePath.split(/[\\/]/u);
  const file = parts.at(-1)?.replace(/\.png$/iu, "");
  const parent = parts.at(-2);
  if (
    file !== undefined &&
    file !== "" &&
    !["result", "source", "revision"].includes(file.toLowerCase())
  ) {
    return file;
  }
  if (
    parts.length > 2 &&
    parent !== undefined &&
    parent !== "" &&
    !/^(?:revision-)?[a-f0-9-]{36}$/iu.test(parent)
  ) {
    return parent;
  }
  return revision
    ? `Asset ${revision.assetId.slice(0, 4)} · R ${revision.revisionId.slice(0, 4)}`
    : "Approved Revision";
}
