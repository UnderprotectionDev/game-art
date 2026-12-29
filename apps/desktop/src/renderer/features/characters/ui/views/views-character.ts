import type { Project } from "@gameartcraft/contracts";

import { isRevisionEntry } from "../../../candidates/ui/import-session";
import { assetRevisions, revisionLabel } from "../../../exports/ui/export-data";
import { assetDisplayName } from "../../../library/ui/asset-name";

/** The character as the Library lists it, known before its views are read. */
export interface ViewsCharacter {
  assetId: string;
  revisionId: string;
  name: string;
  /** Its Revision, e.g. "R2". */
  revision: string;
  width: number;
}

/** The Views the Library tab shows in place of the gallery. */
export interface ViewsPage {
  assetId: string;
  /** Browsing the Library again closes the page. */
  browseVersion: number;
}

/** Whom the page shows, while it is open and the Asset is still there. */
export function viewsCharacter(
  records: Project["generationRecords"],
  page: ViewsPage | undefined,
  browseVersion: number
): ViewsCharacter | undefined {
  if (page?.browseVersion !== browseVersion) {
    return undefined;
  }
  const { assetId } = page;
  const active = records
    .filter(isRevisionEntry)
    .find(
      ({ activeRevision, approvedRevision }) =>
        activeRevision === true && approvedRevision.assetId === assetId
    );
  if (active === undefined) {
    return undefined;
  }
  const { revisionId } = active.approvedRevision;
  return {
    assetId,
    revisionId,
    name: assetDisplayName(active),
    revision: revisionLabel(assetRevisions(records, assetId), revisionId),
    width: active.revisionResult.width,
  };
}
