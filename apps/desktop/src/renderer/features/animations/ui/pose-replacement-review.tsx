import {
  motionSettings,
  motionReplacement,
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
import { Progress } from "@gameartcraft/ui/components/progress";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

import { CancelJob } from "../../jobs/ui/cancel-job";
import { jobErrorMessage, jobRejected } from "../../jobs/ui/job-queries";
import {
  latestAttempt,
  shortJobId,
  slotErrorLabel,
} from "../../jobs/ui/job-view-model";
import { useRetrySlot } from "../../jobs/ui/retry-slot";
import type { JobsContext } from "../../jobs/ui/workspace/types";
import { clockTime, jobStartedAt, useElapsed } from "./clip-clock";
import {
  poseLabel,
  redrawCandidate,
  redrawFailed,
  redrawUnresolved,
} from "./clip-frame-state";
import type { ClipIdentity, PoseState } from "./clip-frame-state";
import type { ClipStageComparison, InspectorControls } from "./clip-player";
import {
  FixSteps,
  InspectorFooter,
  InspectorHeading,
  ProblemCard,
  ProblemStepper,
  RedrawContext,
} from "./frame-inspector";
import type { ClipReferenceView } from "./frame-inspector";

type EditReview = (action: ClipReviewEditInput["action"]) => Promise<unknown>;
type ReplacementResult = NonNullable<ClipPreviewInput["replacement"]>;

/** Everything a pose's inspector reads, whichever state the pose is in. */
export interface PoseInspection {
  clip: ClipPreview;
  ctx: JobsContext;
  identity: ClipIdentity;
  reference: ClipReferenceView;
  states: readonly PoseState[];
  pose: number;
  controls: InspectorControls;
  editPending: boolean;
  editReview: EditReview;
  /** Opens the clip in the clip editor. */
  editClip?: () => void;
  /** Opens a redraw's own Job details. */
  openDetail?: (jobId: string) => void;
}

function JobLink({
  job,
  openDetail,
}: {
  job: GenerationJob;
  openDetail?: (jobId: string) => void;
}) {
  return openDetail === undefined ? (
    <span className="clip-job-id">{shortJobId(job)}</span>
  ) : (
    <Button
      type="button"
      variant="ghost"
      className="clip-header-link"
      aria-label={`Job details ${shortJobId(job)}`}
      onClick={() => {
        openDetail(job.id);
      }}
    >
      {shortJobId(job)}
    </Button>
  );
}

function ReplacementStage({
  before,
  proposed,
  showCurrent,
  setShowCurrent,
  comparison,
  label,
}: {
  before: ClipPreview["poses"][number];
  proposed: NonNullable<ClipPreview["poses"][number]>;
  showCurrent: boolean;
  setShowCurrent: (value: boolean) => void;
  comparison: ClipStageComparison;
  label: string;
}) {
  const frame = showCurrent ? before : proposed;
  return (
    <>
      {comparison.active && (
        <figure
          className="clip-preview-pose clip-comparison-pose"
          data-state={showCurrent ? "ready" : "new"}
        >
          {frame ? (
            <img
              alt={showCurrent ? "Original on stage" : "Replacement on stage"}
              src={frame.png}
            />
          ) : (
            <p>Missing source pose</p>
          )}
          {!showCurrent && <figcaption>{label}′</figcaption>}
        </figure>
      )}
      <fieldset
        className="clip-stage-tabs clip-comparison-controls"
        aria-label="Compare on stage"
      >
        <Button
          type="button"
          size="compact"
          variant="ghost"
          aria-pressed={!showCurrent}
          onClick={() => {
            setShowCurrent(false);
          }}
        >
          New {label}′
        </Button>
        <Button
          type="button"
          size="compact"
          variant="ghost"
          aria-pressed={showCurrent}
          onClick={() => {
            setShowCurrent(true);
          }}
        >
          Old {label}
        </Button>
        <Button
          type="button"
          size="compact"
          variant="ghost"
          aria-pressed={comparison.checker}
          onClick={() => {
            comparison.toggleChecker();
          }}
        >
          Checker
        </Button>
      </fieldset>
    </>
  );
}

/** Without AI, keeping a marked frame is the only answer that works. */
function firstFix(canGenerate: boolean, marked: boolean) {
  return !canGenerate && marked ? "decide" : "redraw";
}

function useRedraw(
  { ctx, clip, identity, pose, editReview, controls }: PoseInspection,
  initialPrompt: string,
  onSubmit: () => void
) {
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
  // Only an unconfirmed request keeps its text and identity for the next try.
  const unconfirmed =
    start.isError && !jobRejected(start.error) ? start.variables : undefined;
  const submit = async (value: string) => {
    const prompt = value.trim();
    if (
      !ctx.canGenerate ||
      start.isPending ||
      (unconfirmed !== undefined && unconfirmed.prompt !== prompt)
    ) {
      return;
    }
    const parsed = startJobInputSchema.safeParse({
      projectId: ctx.projectId,
      requestId: unconfirmed?.requestId ?? crypto.randomUUID(),
      candidateCount: 1,
      settings: motionSettings({ width: clip.size, height: clip.size }),
      referenceRevisionId: clip.referenceRevisionId,
      paletteId: clip.paletteId ?? undefined,
      motion: {
        replacement: {
          clipJobId: identity.jobId,
          clipResultId: identity.resultId,
          pose,
        },
      },
      prompt,
    });
    if (!parsed.success) {
      return;
    }
    onSubmit();
    try {
      // The mark keeps the pose open until the user decides on the result.
      if (clip.poses[pose] !== null && !clip.problems[pose]) {
        await editReview({ type: "setProblem", pose, marked: true });
      }
      await start.mutateAsync(parsed.data);
    } catch {
      // Both mutations show their own error.
    }
  };
  const form = useForm({
    defaultValues: {
      fix: firstFix(ctx.canGenerate, clip.problems[pose] ?? false),
      prompt: initialPrompt,
    },
    onSubmit: async ({ value }) => {
      if (value.fix === "redraw") {
        await submit(value.prompt);
        return;
      }
      const marked = !(clip.problems[pose] ?? false);
      const saved = await editReview({
        type: "setProblem",
        pose,
        marked,
      }).catch(() => null);
      const marksNow = saved === null ? !marked : marked;
      form.setFieldValue("fix", firstFix(ctx.canGenerate, marksNow));
      if (saved !== null && !marked) {
        controls.moveOn(pose);
      }
    },
  });
  return { form, start, unconfirmed: unconfirmed !== undefined };
}

function FixOption({
  name,
  title,
  detail,
  selected,
  disabled,
  select,
  children,
}: {
  name: string;
  title: string;
  detail?: string;
  selected: boolean;
  disabled?: boolean;
  select?: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="clip-fix-option" data-selected={selected}>
      <label>
        <input
          type="radio"
          name={name}
          checked={selected}
          disabled={disabled}
          onChange={select}
        />
        <span>{title}</span>
        {detail !== undefined && <small>{detail}</small>}
      </label>
      {children}
    </div>
  );
}

/** Choose how to fix one pose. A pose without a problem offers the same
 * redraw and can be marked for later. */
function FixOptions({
  inspection,
  initialPrompt,
  onSubmit,
}: {
  inspection: PoseInspection;
  initialPrompt: string;
  onSubmit: () => void;
}) {
  const { clip, ctx, states, pose, reference, editPending } = inspection;
  const id = useId();
  const label = poseLabel(clip.playbackCells, pose);
  const { form, start, unconfirmed } = useRedraw(
    inspection,
    initialPrompt,
    onSubmit
  );
  const marked = clip.problems[pose] ?? false;
  const missing = clip.poses[pose] === null;
  const decideLabel = marked
    ? `Keep ${label} as it is`
    : `Mark ${label} as a problem`;
  return (
    <form
      className="clip-pose-form"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="fix">
        {(field) => (
          <fieldset className="clip-fix-options">
            <legend>
              {marked || missing
                ? `How do you want to fix ${label}?`
                : `Something wrong with ${label}?`}
            </legend>
            <FixOption
              name={id}
              title={`Redraw only ${label} with AI`}
              detail="1 request"
              selected={field.state.value === "redraw"}
              disabled={start.isPending}
              select={() => {
                field.handleChange("redraw");
              }}
            >
              {field.state.value === "redraw" && (
                <>
                  <RedrawContext
                    clip={clip}
                    pose={pose}
                    label={label}
                    reference={reference}
                    heading={`The AI sees ${reference.revision ?? "the reference"} and your text`}
                  />
                  <form.Field name="prompt">
                    {(prompt) => (
                      <div className="clip-fix-prompt">
                        <Textarea
                          aria-label={`Description for ${label}`}
                          placeholder={`Describe how ${label} should look…`}
                          maxLength={PROMPT_MAX_UTF16_UNITS}
                          value={prompt.state.value}
                          disabled={start.isPending || unconfirmed}
                          onChange={(event) => {
                            prompt.handleChange(event.target.value);
                          }}
                          onBlur={prompt.handleBlur}
                          size="compact"
                        />
                        <small>
                          {initialPrompt === ""
                            ? "Say what this frame should show"
                            : "Filled from the last try · edit if you like"}
                        </small>
                      </div>
                    )}
                  </form.Field>
                </>
              )}
            </FixOption>
            {!missing && states[pose]?.kind !== "new" && (
              <FixOption
                name={id}
                title={decideLabel}
                selected={field.state.value === "decide"}
                disabled={start.isPending || unconfirmed}
                select={() => {
                  field.handleChange("decide");
                }}
              />
            )}
          </fieldset>
        )}
      </form.Field>
      <InspectorFooter
        clip={clip}
        states={states}
        pose={pose}
        editClip={inspection.editClip}
      >
        {start.isError && (
          <p role="alert">
            {jobErrorMessage(
              start.error,
              "Could not confirm submission. Confirm the same pose request to check its status."
            )}
          </p>
        )}
        {!ctx.canGenerate && (
          <p>AI is not available. You can still mark or keep frames.</p>
        )}
        <form.Subscribe selector={(state) => state.values}>
          {({ fix, prompt }) =>
            fix === "decide" ? (
              <Button type="submit" disabled={editPending}>
                {decideLabel}
              </Button>
            ) : (
              <Button
                type="submit"
                disabled={
                  !ctx.canGenerate ||
                  prompt.trim() === "" ||
                  start.isPending ||
                  editPending
                }
              >
                {unconfirmed
                  ? "Confirm pose request"
                  : `Redraw ${label} · 1 AI request`}
              </Button>
            )
          }
        </form.Subscribe>
        {start.isPending && <output>Submitting one pose request…</output>}
      </InspectorFooter>
    </form>
  );
}

function RedrawProgress({
  inspection,
  job,
}: {
  inspection: PoseInspection;
  job: GenerationJob;
}) {
  const { clip, ctx, states, pose, reference, openDetail } = inspection;
  const label = poseLabel(clip.playbackCells, pose);
  const drawing = states[pose]?.kind === "drawing";
  const startedAt = drawing ? jobStartedAt(job) : undefined;
  const elapsed = useElapsed(startedAt);
  let title = drawing ? `Drawing ${label}` : `${label} is waiting to be sent`;
  if (job.cancelRequested) {
    title = `Cancelling the redraw of ${label}`;
  }
  return (
    <>
      <FixSteps
        steps={[
          { label: "AI redraw chosen", tone: "done" },
          { label: drawing ? "Drawing" : "Waiting", tone: "current" },
        ]}
      />
      <div className="clip-redraw-card" data-tone="info">
        <div>
          <Spinner aria-hidden="true" />
          <div>
            <output>{title}</output>
            <p>
              <JobLink job={job} openDetail={openDetail} /> · Codex · 1 AI
              request
            </p>
          </div>
        </div>
        <Progress aria-label={title} value={drawing ? 1 : 0} max={2} />
        {elapsed !== undefined && startedAt !== undefined && (
          <p className="clip-job-position">
            <span>{elapsed}</span>
            <span>started {clockTime(startedAt)}</span>
          </p>
        )}
        <blockquote>“{job.request.prompt}”</blockquote>
      </div>
      <RedrawContext
        clip={clip}
        pose={pose}
        label={label}
        reference={reference}
        heading={`Sent to the AI: ${reference.revision ?? "the reference"} and your text`}
      />
      <InspectorFooter
        editClip={inspection.editClip}
        clip={clip}
        states={states}
        pose={pose}
        note={`You can keep working. ${label}′ appears in the strip when it is ready.`}
      >
        <CancelJob
          jobs={ctx.jobs}
          projectId={ctx.projectId}
          job={job}
          label="Cancel redraw"
          variant="secondary"
        />
      </InspectorFooter>
    </>
  );
}

function RedrawFailure({
  inspection,
  job,
  edit,
}: {
  inspection: PoseInspection;
  job: GenerationJob;
  edit: () => void;
}) {
  const {
    clip,
    ctx,
    states,
    pose,
    reference,
    editPending,
    editReview,
    openDetail,
  } = inspection;
  const { retry, error } = useRetrySlot(ctx.jobs, ctx.projectId);
  const label = poseLabel(clip.playbackCells, pose);
  const [slot] = job.slots;
  const attempt = latestAttempt(slot);
  const unresolved = redrawUnresolved(job);
  return (
    <>
      <FixSteps
        steps={[
          { label: "AI redraw chosen", tone: "done" },
          { label: "Redraw failed", tone: "failed" },
        ]}
      />
      <div className="clip-redraw-card" data-tone="danger">
        <div>
          <span className="clip-alert-mark" aria-hidden="true">
            !
          </span>
          <div>
            <output>{label} was not redrawn</output>
            <p>
              <JobLink job={job} openDetail={openDetail} />
              {!unresolved && ` · ${slotErrorLabel(slot)}`}
            </p>
          </div>
        </div>
        <p>
          {unresolved
            ? "Codex stopped before confirming a result. The earlier request may have been counted. Trying again sends a new one."
            : "Codex did not return a usable frame."}{" "}
          {clip.poses[pose]
            ? `The old ${label} is still in the clip and nothing else changed.`
            : "Nothing in the clip changed."}
        </p>
        <blockquote>“{job.request.prompt}”</blockquote>
      </div>
      <RedrawContext
        clip={clip}
        pose={pose}
        label={label}
        reference={reference}
        heading={`Sent to the AI: ${reference.revision ?? "the reference"} and your text`}
      />
      <InspectorFooter
        clip={clip}
        states={states}
        pose={pose}
        editClip={inspection.editClip}
      >
        {retry.isError && <p role="alert">{error}</p>}
        {slot.retryEligible && attempt !== undefined && (
          <Button
            type="button"
            disabled={!ctx.canGenerate || retry.isPending}
            onClick={() => {
              retry.mutate({
                projectId: ctx.projectId,
                jobId: job.id,
                slotId: slot.id,
                attemptId: attempt.id,
              });
            }}
          >
            {retry.isPending ? "Requesting retry…" : "Try again · 1 AI request"}
          </Button>
        )}
        {!unresolved && (
          <Button
            type="button"
            variant="secondary"
            size="compact"
            onClick={edit}
          >
            Edit description
          </Button>
        )}
        {clip.problems[pose] && (
          <Button
            type="button"
            variant="secondary"
            size="compact"
            disabled={editPending}
            onClick={() => {
              void editReview({
                type: "setProblem",
                pose,
                marked: false,
              }).catch(() => null);
            }}
          >
            Keep {label} as it is
          </Button>
        )}
      </InspectorFooter>
    </>
  );
}

const headChoices = [
  { type: "fullHeadCore", label: "Full head core", field: "full" },
  { type: "scaledHeadCore", label: "Scaled head core", field: "scaled" },
  { type: "partialHeadCore", label: "Partial head core", field: "partial" },
] as const;

function CompareReplacement({
  inspection,
  job,
  before,
  replacement,
  result,
  previousResultId,
  readOnly,
  edit,
}: {
  inspection: PoseInspection;
  job: GenerationJob;
  before: ClipPreview["poses"][number];
  replacement: NonNullable<ClipPreview["replacement"]>;
  result: ReplacementResult;
  previousResultId: string;
  readOnly: boolean;
  edit?: () => void;
}) {
  const { clip, ctx, states, pose, controls, reference } = inspection;
  const { editPending, editReview } = inspection;
  const { comparison } = controls;
  const label = poseLabel(clip.playbackCells, pose);
  const [showCurrent, setShowCurrent] = useState(false);
  const form = useForm({
    defaultValues: {
      choice: "generated" as ReplacementChoice,
      identity: false,
      pose: false,
    },
    onSubmit: async ({ value }) => {
      if (value.identity && value.pose && !editPending) {
        await editReview({
          type: "applyReplacement",
          result,
          previousResultId,
          choice: value.choice,
          identityApproved: true,
          poseApproved: true,
        }).catch(() => null);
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
  const approvals = [
    { name: "pose", title: "Motion", label: "Approve motion pose" },
    {
      name: "identity",
      title: "Identity",
      label: "Approve character identity",
    },
  ] as const;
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
              {comparison &&
                selected?.frame &&
                createPortal(
                  <ReplacementStage
                    before={before}
                    proposed={selected.frame}
                    showCurrent={showCurrent}
                    setShowCurrent={setShowCurrent}
                    comparison={comparison}
                    label={label}
                  />,
                  comparison.target
                )}
              <div className="clip-loop-pair">
                <figure>
                  {before ? (
                    <img alt="Current pose" src={before.png} />
                  ) : (
                    <p>Missing source pose</p>
                  )}
                  <figcaption>{label} · before</figcaption>
                </figure>
                <figure data-new>
                  <img alt="Proposed pose" src={selected?.frame?.png} />
                  <figcaption>{label}′ · new</figcaption>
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
                      size="compact"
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
      <div className="clip-redraw-prompt">
        <p>
          <strong>Description for {label}</strong>
          {reference.revision !== undefined && (
            <span>ref {reference.revision}</span>
          )}
        </p>
        <blockquote>{job.request.prompt}</blockquote>
      </div>
      {!readOnly && (
        <>
          <div className="clip-approvals">
            {approvals.map((approval) => (
              <form.Field key={approval.name} name={approval.name}>
                {(field) => (
                  <label>
                    <span aria-hidden="true">{approval.title}</span>
                    <Checkbox
                      name={field.name}
                      aria-label={approval.label}
                      checked={field.state.value}
                      disabled={editPending}
                      onCheckedChange={(checked) => {
                        field.handleChange(checked);
                      }}
                    />
                    <span>{approval.label}</span>
                  </label>
                )}
              </form.Field>
            ))}
          </div>
          <InspectorFooter
            editClip={inspection.editClip}
            clip={clip}
            states={states}
            pose={pose}
            note={`Only ${label} changes.`}
          >
            <form.Subscribe
              selector={(state) => state.values.identity && state.values.pose}
            >
              {(approved) => (
                <Button type="submit" disabled={!approved || editPending}>
                  Accept {label}′
                </Button>
              )}
            </form.Subscribe>
            <div>
              <Button
                type="button"
                variant="secondary"
                size="compact"
                disabled={editPending}
                onClick={() => {
                  void editReview({ type: "rejectReplacement", result }).catch(
                    () => null
                  );
                }}
              >
                Keep old {label}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="compact"
                disabled={editPending || !ctx.canGenerate}
                onClick={edit}
              >
                Edit and retry
              </Button>
            </div>
          </InspectorFooter>
        </>
      )}
    </form>
  );
}

function PendingReplacement({
  inspection,
  job,
  result,
  readOnly,
  edit,
}: {
  inspection: PoseInspection;
  job: GenerationJob;
  result: ReplacementResult;
  readOnly: boolean;
  edit?: () => void;
}) {
  const { clip, ctx, identity, pose, editPending, editReview } = inspection;
  const label = poseLabel(clip.playbackCells, pose);
  const review = useQuery(
    ctx.jobs.clipPreview.queryOptions({
      input: { ...identity, replacement: result },
      networkMode: "always",
      retry: false,
    })
  );
  const replacement = review.data?.replacement;
  return (
    <>
      {readOnly ? (
        <output>Earlier redraw of {label}.</output>
      ) : (
        <FixSteps
          steps={[
            { label: "Redrawn by AI", tone: "done" },
            { label: "Check the new frame", tone: "current" },
          ]}
        />
      )}
      {review.isError && (
        <>
          <p role="alert">
            {jobErrorMessage(
              review.error,
              "Could not preview the replacement."
            )}
          </p>
          {edit && (
            <Button type="button" variant="secondary" onClick={edit}>
              Edit and retry
            </Button>
          )}
          {!readOnly && (
            <Button
              type="button"
              variant="secondary"
              disabled={editPending}
              onClick={() => {
                void editReview({ type: "rejectReplacement", result }).catch(
                  () => null
                );
              }}
            >
              Keep old {label}
            </Button>
          )}
        </>
      )}
      {!review.isError && !replacement && (
        <output>Preparing replacement preview…</output>
      )}
      {!review.isError && replacement && (
        <CompareReplacement
          key={result.resultId}
          inspection={inspection}
          job={job}
          before={review.data?.poses[pose] ?? null}
          replacement={replacement}
          result={result}
          previousResultId={
            review.data?.appliedResults[pose]?.resultId ?? identity.resultId
          }
          readOnly={readOnly}
          edit={edit}
        />
      )}
    </>
  );
}

function KeyframeToggle({
  clip,
  pose,
  editPending,
  editReview,
}: PoseInspection) {
  const selected = clip.keyframes[pose] ?? false;
  return clip.poses[pose] ? (
    <Button
      type="button"
      variant="ghost"
      className="clip-keyframe"
      aria-pressed={selected}
      disabled={editPending}
      onClick={() => {
        void editReview({
          type: "setKeyframe",
          pose,
          selected: !selected,
        }).catch(() => null);
      }}
    >
      <span aria-hidden="true">{selected ? "◆" : "◇"}</span> Set as keyframe
    </Button>
  ) : null;
}

/** The finished pose a redraw offers. */
export function resultOf(job: GenerationJob): ReplacementResult | undefined {
  const candidate = redrawCandidate(job);
  return candidate && { jobId: job.id, resultId: candidate.resultId };
}

/** An earlier redraw stays readable but can no longer change the clip. */
function EarlierRedraw({
  inspection,
  job,
}: {
  inspection: PoseInspection;
  job: GenerationJob;
}) {
  const result = resultOf(job);
  const label = poseLabel(inspection.clip.playbackCells, inspection.pose);
  return result === undefined ? (
    <output>Earlier redraw of {label} did not finish.</output>
  ) : (
    <PendingReplacement
      key={result.resultId}
      inspection={inspection}
      job={job}
      result={result}
      readOnly
    />
  );
}

/** The fix still to be chosen, with the last description when there is one. */
function ChooseFix({
  inspection,
  onSubmit,
  back,
}: {
  inspection: PoseInspection;
  onSubmit: () => void;
  /** Returns to the redraw whose description is being edited. */
  back?: () => void;
}) {
  const { clip, states, pose, reference } = inspection;
  const state = states[pose];
  const job = state?.job;
  const label = poseLabel(clip.playbackCells, pose);
  const retried =
    job !== undefined &&
    (back !== undefined ||
      redrawFailed(job) ||
      job.slots[0]?.status === "cancelled");
  return (
    <>
      <FixSteps
        steps={[
          { label: "Choose a fix", tone: "current" },
          { label: "Check the new frame", tone: "open" },
        ]}
      />
      {(clip.problems[pose] || clip.poses[pose] === null) && (
        <ProblemCard
          clip={clip}
          pose={pose}
          label={label}
          reference={reference}
        />
      )}
      {clip.appliedResults[pose] && (
        <output className="clip-note">{label} uses the redrawn pose.</output>
      )}
      {back && (
        <Button
          type="button"
          variant="ghost"
          className="clip-header-link"
          onClick={back}
        >
          ‹ Back to the {state?.kind === "new" ? "new frame" : "failed redraw"}
        </Button>
      )}
      <FixOptions
        key={job?.id}
        inspection={inspection}
        initialPrompt={retried ? job.request.prompt : ""}
        onSubmit={onSubmit}
      />
    </>
  );
}

function PoseContent({
  inspection,
  opened,
}: {
  inspection: PoseInspection;
  opened: boolean;
}) {
  const state = inspection.states[inspection.pose];
  const job = state?.job;
  // The Job whose result the user set aside to write a new description.
  const [editedJobId, setEditedJobId] = useState<string>();
  // Submitting marks the pose, which would bring back an earlier failed redraw
  // in place of the form that still holds this request and its error.
  const edit = () => {
    setEditedJobId(job?.id);
  };
  if (state === undefined || job === undefined) {
    return <ChooseFix inspection={inspection} onSubmit={edit} />;
  }
  if (job.id === editedJobId) {
    const covered =
      state.kind === "new" ||
      state.kind === "failed" ||
      (opened && redrawFailed(job));
    return (
      <ChooseFix
        inspection={inspection}
        onSubmit={edit}
        back={
          covered
            ? () => {
                setEditedJobId(undefined);
              }
            : undefined
        }
      />
    );
  }
  if (state.kind === "drawing" || state.kind === "waiting") {
    return <RedrawProgress inspection={inspection} job={job} />;
  }
  const result = state.kind === "new" ? resultOf(job) : undefined;
  if (result !== undefined) {
    return (
      <PendingReplacement
        key={result.resultId}
        inspection={inspection}
        job={job}
        result={result}
        readOnly={false}
        edit={edit}
      />
    );
  }
  if (
    state.kind === "failed" ||
    (redrawFailed(job) && (opened || redrawUnresolved(job)))
  ) {
    return <RedrawFailure inspection={inspection} job={job} edit={edit} />;
  }
  return <ChooseFix inspection={inspection} onSubmit={edit} />;
}

export function PoseReplacementReview({
  inspection,
  openedReplacement,
  historical,
  showLatest,
}: {
  inspection: PoseInspection;
  /** The redraw the user opened from Jobs, when it targets this pose. */
  openedReplacement?: GenerationJob;
  historical: boolean;
  showLatest: () => void;
}) {
  const { clip, pose, states, controls, openDetail } = inspection;
  const target = motionReplacement(openedReplacement?.request.motion);
  const opened = target?.pose === pose ? openedReplacement : undefined;
  const state = states[pose];
  const shown = historical && opened ? opened : state?.job;
  return (
    <>
      <ProblemStepper
        clip={clip}
        states={states}
        pose={pose}
        inspect={controls.inspect}
      />
      <InspectorHeading label={poseLabel(clip.playbackCells, pose)} pose={pose}>
        {shown !== undefined && (historical || state?.kind === "new") ? (
          <span className="clip-job-id">
            <JobLink job={shown} openDetail={openDetail} /> · done
          </span>
        ) : (
          <KeyframeToggle {...inspection} />
        )}
      </InspectorHeading>
      {historical && opened ? (
        <>
          <EarlierRedraw inspection={inspection} job={opened} />
          <Button
            type="button"
            variant="quiet"
            size="compact"
            onClick={showLatest}
          >
            Show the latest state
          </Button>
        </>
      ) : (
        <PoseContent
          inspection={inspection}
          opened={opened !== undefined && opened.id === state?.job?.id}
        />
      )}
    </>
  );
}
