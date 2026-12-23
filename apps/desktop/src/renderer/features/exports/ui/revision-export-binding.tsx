import { useQuery } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { fileName } from "./export-data";

export function RevisionExportBinding({
  exports,
  projectId,
  assetId,
  revisionId,
}: {
  exports: Pick<CoreQueryUtils["exports"], "list">;
  projectId: string;
  assetId: string;
  revisionId: string;
}) {
  const history = useQuery(
    exports.list.queryOptions({
      input: { projectId, assetId },
      networkMode: "always",
      retry: false,
    })
  );
  const previous = history.data?.entries.find(
    (entry) => entry.receipt.revision.revisionId === revisionId
  );
  return previous ? (
    <>
      Export {shortId("E", previous.receipt.exportId)} stays on{" "}
      {shortId("R", revisionId)}. ~/…/
      {fileName(previous.receipt.path)} is not rewritten.
    </>
  ) : (
    "Existing exports stay bound to their original Revision."
  );
}
