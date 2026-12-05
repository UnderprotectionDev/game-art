import { jobErrorSchema, jobErrors } from "@gameartcraft/contracts";
import type { UsageLimit } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

export function UsageLimitNotice({
  jobs,
  projectId,
  status,
  canGenerate,
}: {
  jobs: CoreQueryUtils["jobs"];
  projectId: string;
  status: UsageLimit | undefined;
  canGenerate: boolean;
}) {
  const queries = useQueryClient();
  const refresh = async () => {
    await Promise.all([
      queries.invalidateQueries({
        queryKey: jobs.usageLimit.queryOptions().queryKey,
      }),
      queries.invalidateQueries({
        queryKey: jobs.list.queryOptions({ input: { projectId } }).queryKey,
      }),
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
  if (!status || status.state === "available") {
    return null;
  }
  const error = resume.error ?? recheck.error;
  const code = jobErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  const pending = recheck.isPending || resume.isPending;
  const reset =
    status.state === "blocked" && status.resetsAt !== null
      ? new Date(status.resetsAt * 1000)
      : null;
  return (
    <section
      aria-label="Generation usage limit"
      className="rounded-card border-workbench-divider space-y-2 border p-3"
    >
      {status.state === "blocked" ? (
        <output className="block">
          <span className="block">
            ChatGPT usage limit reached. New submissions are paused.
          </span>
          {reset !== null && (
            <span className="block">
              Reported reset:{" "}
              <time dateTime={reset.toISOString()}>
                {reset.toLocaleString()}
              </time>
            </span>
          )}
        </output>
      ) : (
        <output className="block">
          Usage limit reopened. Confirm before continuing waiting candidates.
        </output>
      )}
      <p>Saved candidates remain available for review.</p>
      {status.state === "blocked" ? (
        <Button
          type="button"
          variant="secondary"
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
          disabled={pending || !canGenerate}
          onClick={() => {
            recheck.reset();
            resume.mutate({ projectId });
          }}
        >
          Continue generation
        </Button>
      )}
      {error && (
        <p role="alert">
          {code.success
            ? jobErrors[code.data].message
            : "Could not verify usage limit status."}
        </p>
      )}
    </section>
  );
}
