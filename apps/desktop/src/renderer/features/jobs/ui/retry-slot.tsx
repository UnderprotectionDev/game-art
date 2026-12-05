import { jobErrors, jobErrorSchema } from "@gameartcraft/contracts";
import type { GenerationJob, RetrySlot } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

export function RetrySlotAction({
  jobs,
  input,
  slot,
  canGenerate,
}: {
  jobs: CoreQueryUtils["jobs"];
  input: RetrySlot;
  slot: GenerationJob["slots"][number];
  canGenerate: boolean;
}) {
  const queries = useQueryClient();
  const retry = useMutation(
    jobs.retry.mutationOptions({
      networkMode: "always",
      retry: false,
      onSettled: async () => {
        await queries.invalidateQueries({
          queryKey: jobs.list.queryOptions({
            input: { projectId: input.projectId },
          }).queryKey,
        });
      },
    })
  );
  const code = jobErrorSchema.safeParse(
    retry.error instanceof ORPCError ? retry.error.code : undefined
  );
  return (
    <div className="space-y-1">
      <p className="text-caption">
        {slot.status === "unknown"
          ? "The earlier request may have reached the provider. Retry sends a new AI request."
          : "Retry sends a new AI request for this slot only."}
      </p>
      <Button
        type="button"
        variant="secondary"
        disabled={!canGenerate || retry.isPending}
        onClick={() => {
          retry.mutate(input);
        }}
      >
        {retry.isPending ? "Requesting retry…" : `Retry slot ${slot.ordinal}`}
      </Button>
      {retry.isSuccess && (
        <output className="text-caption">
          Retry requested. Waiting for the job queue.
        </output>
      )}
      {retry.isError && (
        <p role="alert">
          {code.success
            ? jobErrors[code.data].message
            : "Could not confirm retry. Check the attempt history before retrying."}
        </p>
      )}
    </div>
  );
}
