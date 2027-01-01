import { jobErrors, jobErrorSchema } from "@gameartcraft/contracts";
import type { GenerationJob, RetrySlot } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

/** One retry mutation per slot action; the journal stays the only source of
 * the new Attempt, so success only refreshes the job listing. */
export function useRetrySlot(jobs: CoreQueryUtils["jobs"], projectId: string) {
  const queries = useQueryClient();
  const retry = useMutation(
    jobs.retry.mutationOptions({
      networkMode: "always",
      retry: false,
      onSettled: async () => {
        await queries.invalidateQueries({
          queryKey: jobs.list.queryOptions({ input: { projectId } }).queryKey,
        });
      },
    })
  );
  const code = jobErrorSchema.safeParse(
    retry.error instanceof ORPCError ? retry.error.code : undefined
  );
  const error = code.success
    ? jobErrors[code.data].message
    : "Could not confirm retry. Check the attempt history before retrying.";
  return { retry, error };
}

function retryHint(unknown: boolean, compact: boolean) {
  if (!unknown) {
    return "Retry sends a new AI request for this slot only.";
  }
  return compact
    ? "Retry may count twice."
    : "The earlier request may have reached the provider. Retry sends a new AI request.";
}

export function RetrySlotAction({
  jobs,
  input,
  slot,
  canGenerate,
  compact = false,
}: {
  jobs: CoreQueryUtils["jobs"];
  input: RetrySlot;
  slot: GenerationJob["slots"][number];
  canGenerate: boolean;
  compact?: boolean;
}) {
  const { retry, error } = useRetrySlot(jobs, input.projectId);
  const label = compact ? "Retry" : `Retry slot ${slot.ordinal}`;
  const pendingLabel = compact ? "Retrying…" : "Requesting retry…";
  return (
    <div className={compact ? "composer-retry" : "space-y-1"}>
      {(!compact || slot.status === "unknown") && (
        <p className="text-caption">
          {retryHint(slot.status === "unknown", compact)}
        </p>
      )}
      <Button
        type="button"
        variant="secondary"
        size={compact ? "compact" : "default"}
        aria-label={compact ? `Retry slot ${slot.ordinal}` : undefined}
        title={
          compact ? retryHint(slot.status === "unknown", false) : undefined
        }
        disabled={!canGenerate || retry.isPending}
        onClick={() => {
          retry.mutate(input);
        }}
      >
        {retry.isPending ? pendingLabel : label}
      </Button>
      {retry.isSuccess && !compact && (
        <output className="text-caption">
          Retry requested. Waiting for the job queue.
        </output>
      )}
      {retry.isError && <p role="alert">{error}</p>}
    </div>
  );
}
