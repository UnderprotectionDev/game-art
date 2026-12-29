import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import type { ReactNode } from "react";

import { approvalHold } from "./reference-review";
import type { ReferenceReview } from "./reference-review";

/** Holds an approval control back until every question is answered Yes. The
 * core refuses it too; this says why before anyone tries. */
export function ReferenceGate({
  references,
  projectId,
  resultId,
  approved,
  inJobs,
  trigger,
  children,
}: {
  references: Pick<ReferenceReview["references"], "checks">;
  projectId: string;
  resultId: string;
  approved: boolean;
  /** The questions stand beside this control. */
  inJobs: boolean;
  trigger: {
    label: string;
    variant?: "default" | "secondary";
    className?: string;
  };
  children: ReactNode;
}): ReactNode {
  const reasonId = useId();
  const checks = useQuery(
    references.checks.queryOptions({
      input: { projectId, resultId },
      networkMode: "always",
      retry: false,
    })
  );
  let reason: string | undefined = "Reading the questions…";
  if (checks.data !== undefined) {
    reason = approvalHold(checks.data, inJobs);
  } else if (checks.isError) {
    reason = "The questions couldn’t be read, so this can’t be approved yet.";
  }
  if (approved || reason === undefined) {
    return children;
  }
  return (
    <>
      <Button
        type="button"
        variant={trigger.variant ?? "secondary"}
        className={trigger.className}
        disabled
        focusableWhenDisabled
        aria-describedby={reasonId}
      >
        {trigger.label}
      </Button>
      <p id={reasonId} className="approval-hold">
        {reason}
      </p>
      {checks.isError && !inJobs && (
        <Button
          type="button"
          variant="secondary"
          size="compact"
          onClick={() => {
            void checks.refetch();
          }}
        >
          Read again
        </Button>
      )}
    </>
  );
}
