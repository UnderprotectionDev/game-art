import type { Project } from "@gameartcraft/contracts";

import { isRevisionEntry } from "../../candidates/ui/import-session";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { assetRevisions, revisionLabel } from "../../exports/ui/export-data";
import { referenceDisplayName } from "../../styles/ui/profile-reference";

/** How a clip surface names the approved Revision its clip is drawn from. */
export function clipReference(
  records: Project["generationRecords"] | undefined,
  revisionId: string | undefined
) {
  const entry = records
    ?.filter(isRevisionEntry)
    .find(({ approvedRevision }) => approvedRevision.revisionId === revisionId);
  if (records === undefined || entry === undefined) {
    return null;
  }
  const { assetId, revisionId: id } = entry.approvedRevision;
  const { width, height } = entry.revisionResult;
  return {
    entry,
    name: entry.assetName ?? referenceDisplayName(entry, undefined),
    revision: `${shortId("A", assetId)}/${revisionLabel(assetRevisions(records, assetId), id)}`,
    size: `${width} × ${height}`,
  };
}
