import type { GenerationJob, UsageLimit } from "@gameartcraft/contracts";
import { jobErrorSchema, jobErrors } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { skipToken } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

export const idleJobPollMs = 30_000;

export function jobErrorMessage(error: unknown, fallback: string) {
  const code = jobErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? jobErrors[code.data].message : fallback;
}

const rejections: ReadonlySet<string> = new Set<keyof typeof jobErrors>([
  "INVALID_REQUEST",
  "INPUT_TOO_LARGE",
  "CLIP_SHEET_INVALID",
  "CLIP_FRAME_INVALID",
  "CLIP_PALETTE_REQUIRED",
  "USAGE_LIMIT_REACHED",
  "RATE_LIMIT_UNAVAILABLE",
  "PROVIDER_UNAVAILABLE",
]);

/** The core refused the Job before saving it. Any other error, such as an
 * unavailable journal, can hide an accepted request. */
export function jobRejected(error: unknown) {
  return error instanceof ORPCError && rejections.has(String(error.code));
}

/** The drawn sheet has no four whole poses, so no clip can come from it. */
export function sheetUnusable(error: unknown) {
  return error instanceof ORPCError && error.code === "CLIP_SHEET_INVALID";
}

/** A sheet that cannot be cut stays that way. Asking again would only put
 * the wait back on screen each time the window gets the focus. */
const askClipAgain = ({ state }: { state: { error: unknown } }) =>
  !sheetUnusable(state.error);

export const clipPreviewReads = {
  networkMode: "always",
  retry: false,
  refetchOnWindowFocus: askClipAgain,
  refetchOnReconnect: askClipAgain,
  retryOnMount: askClipAgain,
} as const;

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

/** Polls so a journal that was only inaccessible recovers by itself. */
export function journalStatusOptions(
  jobs: Pick<CoreQueryUtils["jobs"], "journal">,
  projectId: string
) {
  return jobs.journal.queryOptions({
    input: { projectId },
    retry: false,
    networkMode: "always",
    staleTime: idleJobPollMs,
    refetchInterval: idleJobPollMs,
  });
}

/** Re-reads everything the job journal answers. */
export async function refreshJournal(
  queries: QueryClient,
  jobs: Pick<CoreQueryUtils["jobs"], "journal" | "list" | "usageLimit">,
  projectId: string
) {
  await Promise.all(
    [
      jobs.journal.queryKey({ input: { projectId } }),
      jobs.list.queryKey({ input: { projectId } }),
      jobs.usageLimit.queryKey(),
    ].map(async (queryKey) => {
      await queries.invalidateQueries({ queryKey });
    })
  );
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
          (job.persistenceFailure?.retrying !== false &&
            (!paused ||
              job.slots.some(
                (slot) =>
                  slot.status === "running" ||
                  slot.status === "candidateAwaitingTurn"
              ))))
    ) ?? false
  );
}
