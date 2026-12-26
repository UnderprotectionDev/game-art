import {
  motionSettings,
  PROMPT_MAX_UTF16_UNITS,
  startJobInputSchema,
} from "@gameartcraft/contracts";
import type {
  ClipPreview,
  ClipPreviewInput,
  ClipReviewEditInput,
  GenerationJob,
  ReplacementChoice,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Checkbox } from "@gameartcraft/ui/components/checkbox";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId } from "react";

import { jobErrorMessage } from "../../jobs/ui/job-queries";
import { latestAttempt, slotCandidate } from "../../jobs/ui/job-view-model";
import { RetrySlotAction } from "../../jobs/ui/retry-slot";
import type { JobsContext } from "../../jobs/ui/workspace/types";

type EditReview = (action: ClipReviewEditInput["action"]) => void;
type ClipIdentity = Omit<ClipPreviewInput, "replacement">;
type ReplacementResult = NonNullable<ClipPreviewInput["replacement"]>;

function ReplacementRequest({
  ctx,
  job,
  identity,
  poseIndex,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  identity: ClipIdentity;
  poseIndex: number;
}) {
  const promptId = useId();
  const queries = useQueryClient();
  const listKey = ctx.jobs.list.queryKey({
    input: { projectId: ctx.projectId },
  });
  const start = useMutation(
    ctx.jobs.start.mutationOptions({
      networkMode: "always",
      retry: false,
      onSettled: async () => {
        await queries.invalidateQueries({ queryKey: listKey });
      },
    })
  );
  const form = useForm({
    defaultValues: { prompt: "" },
    onSubmit: async ({ value }) => {
      const prompt = value.prompt.trim();
      if (
        !ctx.canGenerate ||
        start.isPending ||
        (start.isError && start.variables?.prompt !== prompt)
      ) {
        return;
      }
      const parsed = startJobInputSchema.safeParse({
        projectId: ctx.projectId,
        requestId:
          start.isError && start.variables !== undefined
            ? start.variables.requestId
            : crypto.randomUUID(),
        candidateCount: 1,
        settings: motionSettings,
        referenceRevisionId: job.request.referenceRevisionId,
        paletteId: job.request.paletteId,
        motion: {
          replacement: {
            clipJobId: identity.jobId,
            clipResultId: identity.resultId,
            pose: poseIndex,
          },
        },
        prompt,
      });
      if (parsed.success) {
        await start.mutateAsync(parsed.data).catch(() => null);
      }
    },
  });
  return (
    <form
      className="clip-pose-form"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="prompt">
        {(field) => (
          <>
            <label htmlFor={promptId}>
              Description for pose {poseIndex + 1}
            </label>
            <Textarea
              id={promptId}
              maxLength={PROMPT_MAX_UTF16_UNITS}
              value={field.state.value}
              disabled={start.isPending || start.isError}
              onChange={(event) => {
                field.handleChange(event.target.value);
              }}
              onBlur={field.handleBlur}
              size="compact"
            />
          </>
        )}
      </form.Field>
      <form.Subscribe
        selector={(state) => state.values.prompt.trim().length > 0}
      >
        {(hasPrompt) => (
          <Button
            type="submit"
            disabled={!ctx.canGenerate || !hasPrompt || start.isPending}
          >
            {start.isError
              ? "Confirm pose request"
              : `Regenerate pose ${poseIndex + 1}`}
          </Button>
        )}
      </form.Subscribe>
      {start.isPending && <output>Submitting one pose request…</output>}
      {start.isError && (
        <p role="alert">
          {jobErrorMessage(
            start.error,
            "Could not confirm submission. Confirm the same pose request to check its status."
          )}
        </p>
      )}
    </form>
  );
}

const headChoices = [
  { type: "fullHeadCore", label: "Full head core", field: "full" },
  { type: "scaledHeadCore", label: "Scaled head core", field: "scaled" },
  { type: "partialHeadCore", label: "Partial head core", field: "partial" },
] as const;

function CompareReplacement({
  before,
  replacement,
  result,
  previousResultId,
  editPending,
  editReview,
}: {
  before: ClipPreview["poses"][number];
  replacement: NonNullable<ClipPreview["replacement"]>;
  result: ReplacementResult;
  previousResultId: string;
  editPending: boolean;
  editReview: EditReview;
}) {
  const form = useForm({
    defaultValues: {
      choice: "generated" as ReplacementChoice,
      identity: false,
      pose: false,
    },
    onSubmit: ({ value }) => {
      if (value.identity && value.pose && !editPending) {
        editReview({
          type: "applyReplacement",
          result,
          previousResultId,
          choice: value.choice,
          identityApproved: true,
          poseApproved: true,
        });
      }
    },
  });
  const options = [
    {
      type: "generated" as const,
      label: "Generated pose",
      frame: replacement.generated,
    },
    ...headChoices.map((option) => ({
      ...option,
      frame: replacement.headCore?.[option.field] ?? undefined,
    })),
  ];
  const reject = (
    <Button
      type="button"
      variant="secondary"
      disabled={editPending}
      onClick={() => {
        editReview({ type: "rejectReplacement", result });
      }}
    >
      Keep current pose
    </Button>
  );
  return (
    <form
      className="clip-pose-form"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="choice">
        {(field) => {
          const selected = options.find(
            (option) => option.type === field.state.value
          );
          return (
            <>
              <div className="clip-loop-pair">
                <figure>
                  <img alt="Current pose" src={before.png} />
                  <figcaption>Current pose</figcaption>
                </figure>
                <figure>
                  <img alt="Proposed pose" src={selected?.frame?.png} />
                  <figcaption>{selected?.label}</figcaption>
                </figure>
              </div>
              {replacement.headCore && (
                <fieldset className="clip-head-core">
                  <legend>Head-core preview</legend>
                  {options.map((option) => (
                    <Button
                      key={option.type}
                      type="button"
                      variant="secondary"
                      aria-pressed={field.state.value === option.type}
                      disabled={option.frame === undefined || editPending}
                      onClick={() => {
                        field.handleChange(option.type);
                        form.setFieldValue("identity", false);
                        form.setFieldValue("pose", false);
                      }}
                    >
                      {option.label}
                      {option.frame === undefined && " · no fit"}
                    </Button>
                  ))}
                </fieldset>
              )}
            </>
          );
        }}
      </form.Field>
      <form.Field name="identity">
        {(field) => (
          <label className="clip-approval-check">
            <Checkbox
              name={field.name}
              checked={field.state.value}
              disabled={editPending}
              onCheckedChange={(checked) => {
                field.handleChange(checked);
              }}
            />
            Approve character identity
          </label>
        )}
      </form.Field>
      <form.Field name="pose">
        {(field) => (
          <label className="clip-approval-check">
            <Checkbox
              name={field.name}
              checked={field.state.value}
              disabled={editPending}
              onCheckedChange={(checked) => {
                field.handleChange(checked);
              }}
            />
            Approve motion pose
          </label>
        )}
      </form.Field>
      <div className="clip-head-core">
        <form.Subscribe
          selector={(state) => state.values.identity && state.values.pose}
        >
          {(approved) => (
            <Button type="submit" disabled={!approved || editPending}>
              Apply replacement
            </Button>
          )}
        </form.Subscribe>
        {reject}
      </div>
    </form>
  );
}

function PendingReplacement({
  ctx,
  identity,
  poseIndex,
  result,
  editPending,
  editReview,
}: {
  ctx: JobsContext;
  identity: ClipIdentity;
  poseIndex: number;
  result: ReplacementResult;
  editPending: boolean;
  editReview: EditReview;
}) {
  const review = useQuery(
    ctx.jobs.clipPreview.queryOptions({
      input: { ...identity, replacement: result },
      networkMode: "always",
      retry: false,
    })
  );
  if (review.isError) {
    return (
      <>
        <p role="alert">
          {jobErrorMessage(review.error, "Could not preview the replacement.")}
        </p>
        <div>
          <Button
            type="button"
            variant="secondary"
            disabled={editPending}
            onClick={() => {
              editReview({ type: "rejectReplacement", result });
            }}
          >
            Keep current pose
          </Button>
        </div>
      </>
    );
  }
  const before = review.data?.poses[poseIndex];
  const replacement = review.data?.replacement;
  if (!replacement || !before) {
    return <output>Preparing replacement preview…</output>;
  }
  return (
    <CompareReplacement
      key={result.resultId}
      before={before}
      replacement={replacement}
      result={result}
      previousResultId={
        review.data?.appliedResults[poseIndex]?.resultId ?? identity.resultId
      }
      editPending={editPending}
      editReview={editReview}
    />
  );
}

export function PoseReplacementReview({
  clip,
  ctx,
  job,
  identity,
  listing,
  poseIndex,
  editPending,
  editReview,
}: {
  clip: ClipPreview;
  ctx: JobsContext;
  job: GenerationJob;
  identity: ClipIdentity;
  listing: GenerationJob[];
  poseIndex: number;
  editPending: boolean;
  editReview: EditReview;
}) {
  const child = listing.find(({ request }) => {
    const target =
      typeof request.motion === "object"
        ? request.motion.replacement
        : undefined;
    return (
      target?.clipJobId === job.id &&
      target.clipResultId === identity.resultId &&
      target.pose === poseIndex
    );
  });
  const slot = child?.slots[0];
  const candidate =
    slot?.status === "succeeded" ? slotCandidate(slot) : undefined;
  const applied = clip.appliedResults[poseIndex];
  const rejected = clip.rejectedResults[poseIndex];
  const result =
    child &&
    candidate &&
    candidate.resultId !== applied?.resultId &&
    candidate.resultId !== rejected?.resultId
      ? { jobId: child.id, resultId: candidate.resultId }
      : undefined;
  if (result !== undefined) {
    return (
      <PendingReplacement
        key={result.resultId}
        ctx={ctx}
        identity={identity}
        poseIndex={poseIndex}
        result={result}
        editPending={editPending}
        editReview={editReview}
      />
    );
  }
  if (child?.canCancel === true) {
    return (
      <output>
        Replacement for pose {poseIndex + 1}{" "}
        {child.paused ? "is waiting to be sent" : "is in progress"}.
      </output>
    );
  }
  const attempt = slot && latestAttempt(slot);
  if (
    slot?.retryEligible === true &&
    attempt !== undefined &&
    child !== undefined
  ) {
    return (
      <>
        <output>Replacement for pose {poseIndex + 1} did not finish.</output>
        <RetrySlotAction
          jobs={ctx.jobs}
          input={{
            projectId: ctx.projectId,
            jobId: child.id,
            slotId: slot.id,
            attemptId: attempt.id,
          }}
          slot={slot}
          canGenerate={ctx.canGenerate}
        />
      </>
    );
  }
  return (
    <>
      {applied && <output>Replacement applied to pose {poseIndex + 1}.</output>}
      <ReplacementRequest
        ctx={ctx}
        job={job}
        identity={identity}
        poseIndex={poseIndex}
      />
    </>
  );
}
