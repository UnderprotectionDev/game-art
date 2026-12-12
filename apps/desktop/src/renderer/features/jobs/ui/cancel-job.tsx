import { Button } from "@gameartcraft/ui/components/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

export function CancelJob({
  jobs,
  projectId,
  jobId,
  requested,
  compact = false,
}: {
  jobs: CoreQueryUtils["jobs"];
  projectId: string;
  jobId: string;
  requested: boolean;
  compact?: boolean;
}) {
  const queries = useQueryClient();
  const cancel = useMutation(
    jobs.cancel.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({
          queryKey: jobs.list.queryOptions({ input: { projectId } }).queryKey,
        });
      },
    })
  );
  return (
    <>
      <Button
        variant="secondary"
        size={compact ? "compact" : "default"}
        disabled={cancel.isPending || requested}
        onClick={() => {
          cancel.mutate({ projectId, jobId });
        }}
      >
        {cancel.isPending || requested
          ? "Cancellation requested…"
          : "Cancel job"}
      </Button>
      {cancel.isError && (
        <p role="alert">Could not confirm cancellation. Retry.</p>
      )}
    </>
  );
}
