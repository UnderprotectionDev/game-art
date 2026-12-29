import { viewIntentSchema } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";

/** A direction view is approved in its own review, never as a plain image. Its
 * saved record tells, so a project from another computer works too. */
export function ViewApprovalGate({
  catalog,
  projectId,
  resultId,
  onOpenViews,
  children,
}: {
  catalog: Pick<CoreQueryUtils["library"], "record">;
  projectId: string;
  resultId: string;
  onOpenViews: (characterAssetId: string) => void;
  children: ReactNode;
}): ReactNode {
  const { data: record, isPending } = useQuery(
    catalog.record.queryOptions({
      input: { projectId, resultId },
      networkMode: "always",
      retry: false,
    })
  );
  if (isPending) {
    return null;
  }
  const view = viewIntentSchema.safeParse(
    record?.generation?.requestedSettings.view
  ).data;
  // A local edit of the picture is an ordinary image.
  if (view === undefined || record?.steps[0].local !== null) {
    return children;
  }
  return (
    <Button
      type="button"
      onClick={() => {
        onOpenViews(view.characterAssetId);
      }}
    >
      Review in Views
    </Button>
  );
}
