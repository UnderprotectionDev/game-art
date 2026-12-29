import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { jobListOptions } from "../../../jobs/ui/job-queries";
import { isViewJob } from "./view-review-model";

/** A direction view is approved in its own review, never as a plain image. */
export function ViewApprovalGate({
  jobs,
  projectId,
  resultId,
  onReview,
  children,
}: {
  jobs: Pick<CoreQueryUtils["jobs"], "list">;
  projectId: string;
  resultId: string;
  onReview: (jobId: string) => void;
  children: ReactNode;
}): ReactNode {
  const { data: jobId } = useQuery({
    ...jobListOptions(jobs, projectId),
    select: (list) =>
      list
        .filter(isViewJob)
        .find(({ slots }) =>
          slots.some(({ attempts }) =>
            attempts.some(({ candidate }) => candidate?.resultId === resultId)
          )
        )?.id,
  });
  return jobId === undefined ? (
    children
  ) : (
    <Button
      type="button"
      onClick={() => {
        onReview(jobId);
      }}
    >
      Review direction view
    </Button>
  );
}
