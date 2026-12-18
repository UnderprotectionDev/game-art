import type { GenerationJob, UsageLimit } from "@gameartcraft/contracts";
import { jobErrorSchema, jobErrors } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { skipToken } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

export const idleJobPollMs = 30_000;

export function jobPreviewErrorMessage(error: unknown, fallback: string) {
  const code = jobErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? jobErrors[code.data].message : fallback;
}

export function jobListOptions(
  jobs: Pick<CoreQueryUtils["jobs"], "list">,
  projectId: string | undefined
) {
  return jobs.list.queryOptions({
    input: projectId === undefined ? skipToken : { projectId },
    retry: false,
    networkMode: "always",
    staleTime: idleJobPollMs,
  });
}

export function usageLimitOptions(
  jobs: Pick<CoreQueryUtils["jobs"], "usageLimit">
) {
  return jobs.usageLimit.queryOptions({
    retry: false,
    networkMode: "always",
    staleTime: idleJobPollMs,
  });
}

export function hasActiveJobs(
  jobs: GenerationJob[] | undefined,
  usage: UsageLimit | undefined
) {
  const paused = usage !== undefined && usage.state !== "available";
  return (
    jobs?.some(
      (job) =>
        job.canCancel &&
        (job.cancelRequested ||
          (job.persistenceFailure === null &&
            (!paused ||
              job.slots.some(
                (slot) =>
                  slot.status === "running" ||
                  slot.status === "candidateAwaitingTurn"
              ))))
    ) ?? false
  );
}
