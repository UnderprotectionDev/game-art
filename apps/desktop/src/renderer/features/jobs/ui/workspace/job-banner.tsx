import { jobErrorSchema, jobErrors } from "@gameartcraft/contracts";
import type { GenerationJob, UsageLimit } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { formatClock, formatDateTime } from "@gameartcraft/ui/lib/data-format";
import { ORPCError } from "@orpc/client";
import type { ReactNode } from "react";

import { shortJobId, slotNames } from "../job-view-model";
import type { JobCounts } from "../job-view-model";
import { useUsageLimitActions } from "../usage-limit-notice";
import { Spinner } from "./slot-thumb";
import type { JobsContext } from "./types";

function Banner({
  tone,
  icon,
  title,
  description,
  children,
  error,
}: {
  tone: "warning" | "success" | "info" | "data";
  icon: ReactNode;
  title: ReactNode;
  description: ReactNode;
  children?: ReactNode;
  error?: string;
}) {
  return (
    <section className="jobs-banner" data-tone={tone} aria-label="Job notice">
      <span aria-hidden="true" className="jobs-banner-icon">
        {icon}
      </span>
      <div>
        <output>{title}</output>
        <p>{description}</p>
        {error !== undefined && <p role="alert">{error}</p>}
      </div>
      {children}
    </section>
  );
}

function errorMessage(error: unknown) {
  if (error === null || error === undefined) {
    return null;
  }
  const code = jobErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success
    ? jobErrors[code.data].message
    : "Could not verify usage limit status.";
}

function formatResetTime(reset: Date) {
  return reset.toDateString() === new Date().toDateString()
    ? formatClock(reset)
    : formatDateTime(reset);
}

/** The project-wide usage limit, or the slots left unsent once AI is available.
 * Recheck and continuation stay explicit. */
export function UsageBanner({
  ctx,
  status,
  waiting,
  aside = false,
}: {
  ctx: JobsContext;
  status: UsageLimit;
  /** Another job is on screen, with a next step of its own. */
  aside?: boolean;
  waiting: { count: number; job?: GenerationJob };
}) {
  const { recheck, resume } = useUsageLimitActions(ctx.jobs, ctx.projectId);
  const pending = recheck.isPending || resume.isPending;
  const error = errorMessage(resume.error ?? recheck.error) ?? undefined;
  const counted = (one: string) => (waiting.count === 1 ? one : `${one}s`);
  if (status.state !== "blocked") {
    const unsent = status.state === "available";
    const slots = counted("slot");
    const where = waiting.job ? ` in ${shortJobId(waiting.job)}` : "";
    return (
      <Banner
        tone={unsent ? "warning" : "success"}
        icon={unsent ? "!" : "✓"}
        title={
          unsent
            ? `${waiting.count} ${slots} ${waiting.count === 1 ? "was" : "were"} not sent`
            : "AI usage limit cleared"
        }
        description={
          unsent
            ? `Waiting${where}. No AI request was used.${ctx.connected ? "" : " Recheck the AI Connection first."}`
            : `${waiting.count} unsent ${slots}${where}. No requests sent yet.`
        }
        error={error}
      >
        <Button
          type="button"
          variant={aside ? "secondary" : "default"}
          size="compact"
          disabled={pending || !ctx.connected}
          onClick={() => {
            recheck.reset();
            resume.mutate({ projectId: ctx.projectId });
          }}
        >
          Continue · send {waiting.count} {counted("request")}
        </Button>
      </Banner>
    );
  }
  const reset =
    status.resetsAt === null ? null : new Date(status.resetsAt * 1000);
  return (
    <Banner
      tone="warning"
      icon="!"
      title={
        reset === null ? (
          "AI usage limit reached"
        ) : (
          <>
            AI usage limit reached · resets at{" "}
            <time dateTime={reset.toISOString()}>{formatResetTime(reset)}</time>
          </>
        )
      }
      description={
        reset === null
          ? "Reset unknown · new requests and retries paused. PNGs remain usable."
          : "New requests and retries are paused. PNGs remain usable."
      }
      error={error}
    >
      <Button
        type="button"
        variant="secondary"
        size="compact"
        disabled={pending || !ctx.connected}
        onClick={() => {
          resume.reset();
          recheck.mutate();
        }}
      >
        {recheck.isPending ? "Checking…" : "Recheck"}
      </Button>
    </Banner>
  );
}

export function CancellingBanner({
  job,
  counts,
}: {
  job: GenerationJob;
  counts: JobCounts;
}) {
  const parts: string[] = [];
  if (counts.candidates.length > 0) {
    parts.push(
      `${slotNames(counts.candidates)} ${counts.candidates.length === 1 ? "stays" : "stay"} usable.`
    );
  }
  const stopping = job.slots.filter(
    (slot) =>
      slot.status === "running" || slot.status === "candidateAwaitingTurn"
  );
  if (stopping.length > 0) {
    parts.push(
      `${slotNames(stopping)} ${stopping.length === 1 ? "is" : "are"} stopping.`
    );
  }
  const unsent = [...counts.waiting, ...counts.cancelled].filter(
    (slot) => slot.attempts.length === 0
  );
  if (unsent.length > 0) {
    parts.push(
      `${slotNames(unsent)} ${unsent.length === 1 ? "was" : "were"} not sent.`
    );
  }
  return (
    <Banner
      tone="data"
      icon={<Spinner />}
      title={`Cancelling ${shortJobId(job)}`}
      description={parts.join(" ")}
    />
  );
}

export function UnknownBanner({ counts }: { counts: JobCounts }) {
  const names = slotNames(counts.unknown);
  const saved =
    counts.candidates.length > 0
      ? `${slotNames(counts.candidates)} saved · `
      : "";
  return (
    <Banner
      tone="info"
      icon="i"
      title={`Request outcome unknown for ${names}`}
      description={`${saved}${names} outcome unknown · nothing was sent again.`}
    />
  );
}
