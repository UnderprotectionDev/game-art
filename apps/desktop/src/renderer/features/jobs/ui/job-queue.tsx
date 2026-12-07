import {
  jobErrorSchema,
  jobErrors,
  startJobInputSchema,
} from "@gameartcraft/contracts";
import type { GenerationJob } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@gameartcraft/ui/components/card";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";
import { RetrySlotAction } from "./retry-slot";
import { UsageLimitNotice } from "./usage-limit-notice";

type Slot = GenerationJob["slots"][number];
type Candidate = NonNullable<Slot["attempts"][number]["candidate"]>;
type JobsQueryUtils = CoreQueryUtils["jobs"];
const labels: Record<Slot["status"], string> = {
  waiting: "Waiting",
  running: "Running",
  candidateAwaitingTurn: "Verified candidate / waiting for turn",
  succeeded: "Succeeded",
  candidateTurnIncomplete: "Candidate available / turn incomplete",
  failed: "Failed",
  unknown: "Unknown outcome",
  cancelled: "Cancelled",
};
function slotDetails(slot: Slot) {
  const attempt = slot.attempts.at(-1);
  if (attempt?.terminal === "completed" && slot.status === "failed") {
    return attempt.artifactInvalid
      ? "Turn completed / invalid PNG"
      : "Turn completed / PNG unavailable";
  }
  if (attempt?.terminal === "toolUnavailable") {
    return "Image tool unavailable";
  }
  if (attempt?.terminal === "usageLimit") {
    return "Usage limit reached";
  }
  return labels[slot.status];
}
function Preview({
  jobs,
  projectId,
  jobId,
  candidate,
}: {
  jobs: JobsQueryUtils;
  projectId: string;
  jobId: string;
  candidate: Candidate;
}) {
  const preview = useQuery(
    jobs.preview.queryOptions({
      input: { projectId, jobId, resultId: candidate.resultId },
      retry: false,
      networkMode: "always",
      staleTime: Number.POSITIVE_INFINITY,
    })
  );
  return (
    <figure className="space-y-1">
      {preview.data !== undefined && (
        <img
          src={preview.data}
          alt="Verified candidate"
          className="max-h-32 max-w-full object-contain"
        />
      )}
      {preview.isError && (
        <p role="alert">
          Candidate preview unavailable. The saved record has not been changed.
        </p>
      )}
      <figcaption className="text-caption text-workbench-muted-text break-all">
        {candidate.width} × {candidate.height} · Candidate available for review
      </figcaption>
    </figure>
  );
}

function CancelJob({
  jobs,
  projectId,
  jobId,
  requested,
}: {
  jobs: JobsQueryUtils;
  projectId: string;
  jobId: string;
  requested: boolean;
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

function JobDetail({
  job,
  jobs,
  projectId,
  canGenerate,
}: {
  job: GenerationJob;
  jobs: JobsQueryUtils;
  projectId: string;
  canGenerate: boolean;
}) {
  return (
    <article className="border-workbench-divider space-y-3 border-t pt-3">
      <h3 className="text-subhead break-all">{job.request.prompt}</h3>
      <p className="text-caption font-mono break-all">{job.id}</p>
      <p>
        {job.verifiedCount}/{job.slots.length} candidates ready ·{" "}
        {job.succeededCount}/{job.slots.length} successful
      </p>
      {job.persistenceFailure && (
        <p role="alert" className="break-all">
          {jobErrors[job.persistenceFailure.error].message} Job {job.id} · Slot{" "}
          {job.persistenceFailure.slotId ?? "unknown"} · Attempt{" "}
          {job.persistenceFailure.attemptId ?? "unknown"}. Cancel job to
          reconcile before retrying.
        </p>
      )}
      {job.canCancel && (
        <CancelJob
          jobs={jobs}
          projectId={projectId}
          jobId={job.id}
          requested={job.cancelRequested}
        />
      )}
      <ol className="grid gap-2">
        {job.slots.map((slot) => {
          const attempt = slot.attempts.at(-1);
          return (
            <li
              key={slot.id}
              className="rounded-card bg-workbench-surface-quiet space-y-2 p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <strong>Slot {slot.ordinal}</strong>
                <Badge
                  variant={slot.status === "succeeded" ? "success" : "outline"}
                >
                  {slotDetails(slot)}
                </Badge>
              </div>
              {slot.attempts.map((recorded) => (
                <div key={recorded.id} className="space-y-1">
                  <p className="text-caption font-mono break-all">
                    Attempt {recorded.id} · Turn:{" "}
                    {recorded.terminal ?? "pending"}
                  </p>
                  {recorded.cleanupReason && (
                    <p className="text-caption">
                      {recorded.cleanupReason === "timeout"
                        ? "Turn timed out"
                        : "Cancellation requested"}
                    </p>
                  )}
                  {recorded.candidate && (
                    <Preview
                      jobs={jobs}
                      projectId={projectId}
                      jobId={job.id}
                      candidate={recorded.candidate}
                    />
                  )}
                </div>
              ))}
              {slot.retryEligible && attempt && (
                <RetrySlotAction
                  key={attempt.id}
                  jobs={jobs}
                  input={{
                    projectId,
                    jobId: job.id,
                    slotId: slot.id,
                    attemptId: attempt.id,
                  }}
                  slot={slot}
                  canGenerate={canGenerate && !job.cancelRequested}
                />
              )}
            </li>
          );
        })}
      </ol>
    </article>
  );
}

const inputSchema = startJobInputSchema.omit({
  requestId: true,
  projectId: true,
});

function GenerateForm({
  jobs,
  projectId,
  canGenerate,
  showConnectionHint,
}: {
  jobs: JobsQueryUtils;
  projectId: string;
  canGenerate: boolean;
  showConnectionHint: boolean;
}) {
  const queries = useQueryClient();
  const start = useMutation(
    jobs.start.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({
          queryKey: jobs.list.queryOptions({ input: { projectId } }).queryKey,
        });
      },
    })
  );
  const form = useForm({
    defaultValues: { prompt: "", candidateCount: 4 },
    validators: { onMount: inputSchema, onChange: inputSchema },
    onSubmit: ({ value }) => {
      // A retry of an unacknowledged transport request keeps its request ID.
      const previous = start.variables;
      const requestId =
        start.isError &&
        previous?.projectId === projectId &&
        previous.prompt === value.prompt &&
        previous.candidateCount === value.candidateCount
          ? previous.requestId
          : crypto.randomUUID();
      start.mutate({ ...value, projectId, requestId });
    },
  });
  const code = jobErrorSchema.safeParse(
    start.error instanceof ORPCError ? start.error.code : undefined
  );
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (canGenerate && !start.isPending) {
          void form.handleSubmit();
        }
      }}
    >
      <form.Field name="prompt">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="generation-prompt">Prompt</FieldLabel>
            <Textarea
              id="generation-prompt"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => {
                field.handleChange(event.target.value);
              }}
              maxLength={8192}
              disabled={!canGenerate || start.isPending}
            />
          </Field>
        )}
      </form.Field>
      <form.Field name="candidateCount">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="candidate-count">
              Candidate count (1–4)
            </FieldLabel>
            <Input
              id="candidate-count"
              type="number"
              min={1}
              max={4}
              step={1}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => {
                field.handleChange(event.target.valueAsNumber);
              }}
              disabled={!canGenerate || start.isPending}
            />
          </Field>
        )}
      </form.Field>
      {showConnectionHint && (
        <p className="text-caption">
          Check AI Connection before starting a generation.
        </p>
      )}
      {start.isError && (
        <p role="alert">
          {code.success
            ? jobErrors[code.data].message
            : "Could not confirm the generation request. Retry."}
        </p>
      )}
      <form.Subscribe selector={(state) => state.canSubmit}>
        {(canSubmit) => (
          <Button
            type="submit"
            disabled={!canSubmit || !canGenerate || start.isPending}
          >
            {start.isPending ? "Starting generation…" : "Generate candidates"}
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}

export function JobQueue({
  jobs,
  projectId,
  canGenerate,
}: {
  jobs: JobsQueryUtils;
  projectId: string;
  canGenerate: boolean;
}) {
  const usage = useQuery(
    jobs.usageLimit.queryOptions({
      networkMode: "always",
      retry: false,
      refetchInterval: 500,
    })
  );
  const generationAllowed =
    canGenerate && usage.data?.state === "available" && !usage.isError;
  const listing = useQuery(
    jobs.list.queryOptions({
      input: { projectId },
      networkMode: "always",
      retry: false,
      refetchInterval: 500,
    })
  );
  return (
    <Card className="mt-3">
      <CardHeader>
        <CardTitle>
          <h2>Generation Jobs</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <UsageLimitNotice
          jobs={jobs}
          projectId={projectId}
          status={usage.data}
          canGenerate={canGenerate}
        />
        {usage.isError && (
          <p role="alert">Could not check submission status.</p>
        )}
        <GenerateForm
          jobs={jobs}
          projectId={projectId}
          canGenerate={generationAllowed}
          showConnectionHint={!canGenerate}
        />
        {listing.isError && (
          <p role="alert">Generation job journal unavailable.</p>
        )}
        {listing.isPending && <output>Loading jobs…</output>}
        {listing.data?.length === 0 && <p>No generation jobs yet.</p>}
        {listing.data?.map((job) => (
          <JobDetail
            key={job.id}
            job={job}
            jobs={jobs}
            projectId={projectId}
            canGenerate={generationAllowed}
          />
        ))}
      </CardContent>
    </Card>
  );
}
