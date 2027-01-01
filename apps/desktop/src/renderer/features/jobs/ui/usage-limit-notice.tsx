import { jobErrorSchema, jobErrors } from "@gameartcraft/contracts";
import type { GenerationJob, UsageLimit } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { formatDateTime } from "@gameartcraft/ui/lib/data-format";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";

import type { CoreQueryUtils } from "../../../ipc/client";

/** What Continue sends, said before it is pressed. */
function continuation(waiting: number | undefined) {
  if (waiting === undefined) {
    return "Confirm before continuing waiting candidates.";
  }
  if (waiting === 0) {
    return "No candidate is waiting, so continuing sends nothing.";
  }
  return waiting === 1
    ? "Continuing sends 1 waiting candidate."
    : `Continuing sends ${waiting} waiting candidates.`;
}

function UsageMessage({
  status,
  projectId,
  waiting,
  error,
}: {
  status: Exclude<UsageLimit, { state: "available" }>;
  projectId?: string;
  waiting?: number;
  error: unknown;
}) {
  const code = jobErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  const reset =
    status.state === "blocked" && status.resetsAt !== null
      ? new Date(status.resetsAt * 1000)
      : null;
  return (
    <div className="min-w-[150px] flex-1 space-y-0.5">
      {status.state === "blocked" ? (
        <output className="text-data block leading-5 font-semibold">
          ChatGPT usage limit reached. New submissions are paused.
        </output>
      ) : (
        <output className="text-data block leading-5 font-semibold">
          Usage limit reopened. {continuation(waiting)}
        </output>
      )}
      <p className="text-label text-workbench-muted-text leading-[18px]">
        {reset !== null && (
          <>
            Reported reset:{" "}
            <time dateTime={reset.toISOString()}>{formatDateTime(reset)}</time>{" "}
            ·{" "}
          </>
        )}
        {status.state === "blocked" && reset === null && "Reset unknown · "}
        Saved candidates remain available for review.
      </p>
      {status.state === "awaitingContinuation" && projectId === undefined && (
        <p className="text-caption text-workbench-muted-text">
          Open a project to continue generation.
        </p>
      )}
      {error !== null && error !== undefined && (
        <p role="alert" className="text-workbench-danger-soft text-label">
          {code.success
            ? jobErrors[code.data].message
            : "Could not verify usage limit status."}
        </p>
      )}
    </div>
  );
}

/** Recheck and confirmed continuation share one refresh: the reported limit
 * and the journal's waiting slots are re-read after either settles. */
export function useUsageLimitActions(
  jobs: CoreQueryUtils["jobs"],
  projectId?: string,
  refreshConnection?: () => Promise<unknown>
) {
  const queries = useQueryClient();
  const refresh = async () => {
    await refreshConnection?.();
    await Promise.all([
      queries.invalidateQueries({
        queryKey: jobs.usageLimit.queryOptions().queryKey,
      }),
      ...(projectId === undefined
        ? []
        : [
            queries.invalidateQueries({
              queryKey: jobs.list.queryOptions({ input: { projectId } })
                .queryKey,
            }),
          ]),
    ]);
  };
  const recheck = useMutation(
    jobs.recheckUsageLimit.mutationOptions({
      networkMode: "always",
      onSettled: refresh,
    })
  );
  const resume = useMutation(
    jobs.continueAfterLimit.mutationOptions({
      networkMode: "always",
      onSettled: refresh,
    })
  );
  return { recheck, resume };
}

export function UsageLimitNotice({
  jobs,
  projectId,
  status,
  listing,
  canGenerate,
  refreshConnection,
}: {
  jobs: CoreQueryUtils["jobs"];
  projectId?: string;
  status: UsageLimit | undefined;
  listing?: readonly GenerationJob[];
  canGenerate: boolean;
  refreshConnection?: () => Promise<unknown>;
}) {
  const { recheck, resume } = useUsageLimitActions(
    jobs,
    projectId,
    refreshConnection
  );
  if (!status || status.state === "available") {
    return null;
  }
  const error = resume.error ?? recheck.error;
  const pending = recheck.isPending || resume.isPending;
  return (
    <section
      aria-label="Generation usage limit"
      className="rounded-card border-workbench-border bg-workbench-surface-quiet col-span-full flex flex-wrap items-center gap-3 border py-3 pr-3 pl-4"
    >
      <span
        aria-hidden="true"
        className={
          status.state === "blocked"
            ? "rounded-control bg-workbench-warning text-workbench-on-action grid size-8 shrink-0 place-items-center font-bold"
            : "rounded-control bg-workbench-success text-workbench-on-action grid size-8 shrink-0 place-items-center"
        }
      >
        {status.state === "blocked" ? "!" : <CheckIcon size={18} />}
      </span>
      <UsageMessage
        status={status}
        projectId={projectId}
        waiting={listing?.reduce(
          (total, job) =>
            total +
            job.slots.filter((slot) => slot.status === "waiting").length,
          0
        )}
        error={error}
      />
      {status.state === "blocked" ? (
        <Button
          type="button"
          variant="secondary"
          size="compact"
          disabled={pending || !canGenerate}
          onClick={() => {
            resume.reset();
            recheck.mutate();
          }}
        >
          {recheck.isPending ? "Checking usage limit…" : "Recheck usage limit"}
        </Button>
      ) : (
        <Button
          type="button"
          disabled={pending || !canGenerate || projectId === undefined}
          onClick={() => {
            if (projectId === undefined) {
              return;
            }
            recheck.reset();
            resume.mutate({ projectId });
          }}
        >
          Continue generation
        </Button>
      )}
    </section>
  );
}
