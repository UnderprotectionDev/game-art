import type { ClipAsset } from "@gameartcraft/contracts";

import { shortId } from "../../editor/ui/workspace/editor-env";

/** "A-7C1D/R1", as the Library names a Revision. */
export function approvedLabel({ assetId, active }: ClipAsset) {
  return `${shortId("A", assetId)}/R${active.number}`;
}
