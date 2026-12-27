import { motionClipOptions } from "@gameartcraft/contracts";
import type { GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Progress } from "@gameartcraft/ui/components/progress";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import { skipToken, useQuery } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { CancelJob } from "../../jobs/ui/cancel-job";
import { latestAttempt, shortJobId } from "../../jobs/ui/job-view-model";
import type { Slot } from "../../jobs/ui/job-view-model";
import type { JobsContext } from "../../jobs/ui/workspace/types";
import { clockTime, jobStartedAt, useElapsed } from "./clip-clock";
import { playbackPlans } from "./clip-frame-state";
import { ClipTransport } from "./clip-player";
import { clipReference } from "./clip-reference";
import { useGuideCell, useMotionGuide } from "./motion-guide";
import { motionPreset, walkKeyframes } from "./motion-presets";

import "./clip-review.css";

interface Phase {
  /** Index of the step under way; the steps before it are finished. */
  step: 0 | 1 | 2;
  status: string;
  title: string;
  label: string;
  help: (title: string) => string;
  /** The mark beside the current step. */
  mark: string;
  note: string;
  busy: boolean;
}

function clipPhase(job: GenerationJob, slot: Slot): Phase {
  const attempt = latestAttempt(slot);
  if (job.paused || slot.status === "waiting") {
    return {
      step: 0,
      status: "Waiting to send",
      title: "waiting",
      label: "Waiting",
      help: (title) => `The request for ${title} has not been sent yet.`,
      mark: job.paused ? "not sent" : "queued",
      note: "no AI request yet",
      busy: false,
    };
  }
  if (attempt?.preparation === "pending") {
    return {
      step: 2,
      status: "Preparing the source sheet",
      title: "cutting poses…",
      label: "Preparing",
      help: (title) =>
        `The sprite sheet is here. GameArtCraft is preparing ${title} on this computer.`,
      mark: "now",
      note: "on this computer",
      busy: true,
    };
  }
  return {
    step: 1,
    status:
      slot.status === "candidateAwaitingTurn"
        ? "Finishing the sprite sheet"
        : "Drawing the sprite sheet",
    title: "drawing…",
    label: "Drawing",
    help: (title) =>
      `Codex is drawing one sprite sheet. You can leave — ${title} waits here when done.`,
    mark: "now",
    note: "waiting for Codex",
    busy: true,
  };
}

function pendingPhase(job: GenerationJob, slot: Slot): Phase {
  const phase = clipPhase(job, slot);
  return job.cancelRequested
    ? {
        ...phase,
        status: "Cancelling",
        title: "cancelling…",
        label: "Cancelling",
        help: () => "The job is stopping. Approved Assets are unchanged.",
        mark: "stopping",
        note: "stopping",
      }
    : phase;
}

/** The share of transparent rows under the drawing, so the guide's feet can
 * stand on the ground instead of its image frame. */
function emptyShareBelow(image: HTMLImageElement) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null || width === 0 || height === 0) {
    return 0;
  }
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, width, height);
  for (let index = data.length - 1; index > 0; index -= 4) {
    if ((data[index] ?? 0) > 0) {
      const row = Math.floor(index / 4 / width);
      return (height - 1 - row) / height;
    }
  }
  return 0;
}

/** The preset the job was started from, when its words were not changed. */
function jobPreset({ request }: GenerationJob) {
  const options = motionClipOptions(request.motion);
  const motion =
    options?.preset ?? (request.motion === "walk" ? "walk" : "custom");
  return motionPreset(motion, request.prompt);
}

function StageGuide({ src }: { src: string }) {
  const [drop, setDrop] = useState(0);
  return (
    <img
      className="clip-guide"
      src={src}
      alt="Approved reference silhouette"
      style={{ translate: `-50% ${drop * 100}%` }}
      onLoad={({ currentTarget }) => {
        setDrop(emptyShareBelow(currentTarget));
      }}
    />
  );
}

type StepState = "done" | "busy" | "open";

function stepState(index: number, phase: Phase): StepState {
  if (index < phase.step) {
    return "done";
  }
  return index === phase.step && phase.busy ? "busy" : "open";
}

function StepMark({ state }: { state: StepState }) {
  if (state === "done") {
    return (
      <span className="clip-step-mark" data-state="done" aria-hidden="true">
        <CheckIcon />
      </span>
    );
  }
  return state === "busy" ? (
    <Spinner className="clip-step-spinner" aria-hidden="true" />
  ) : (
    <span className="clip-step-mark" aria-hidden="true" />
  );
}

function ClipProgress({
  phase,
  title,
  source,
  count,
  startedAt,
}: {
  phase: Phase;
  title: string;
  source: string;
  count: number;
  startedAt?: number;
}) {
  const elapsed = useElapsed(startedAt);
  const steps = [
    { now: `Send ${source} and ${title}`, done: `Sent ${source} and ${title}` },
    { now: "Drawing the sprite sheet", done: "Drew the sprite sheet" },
    { now: `Cut 4 poses into ${count} frames`, done: "" },
    { now: "Check motion and look", done: "" },
  ];
  return (
    <>
      <div className="clip-job-progress">
        <div className="clip-job-heading">
          <h3>Making {title}</h3>
          <p>1 AI request · Codex</p>
        </div>
        <div>
          <Progress
            aria-label={phase.status}
            value={phase.step}
            max={steps.length}
          />
          <p className="clip-job-position">
            <span>
              {elapsed ?? `Step ${phase.step + 1} of ${steps.length}`}
            </span>
            <span>
              {elapsed !== undefined &&
                `step ${phase.step + 1} of ${steps.length} · `}
              {phase.note}
            </span>
          </p>
        </div>
      </div>
      <ol className="clip-job-steps" aria-label="Clip generation steps">
        {steps.map(({ now, done }, index) => {
          const finished = index < phase.step;
          const current = index === phase.step;
          return (
            <li key={now} aria-current={current ? "step" : undefined}>
              <StepMark state={stepState(index, phase)} />
              <span>{finished ? done : now}</span>
              {finished && (
                <small>
                  {index === 0 && startedAt !== undefined
                    ? clockTime(startedAt)
                    : "done"}
                </small>
              )}
              {current && <small>{phase.mark}</small>}
            </li>
          );
        })}
      </ol>
    </>
  );
}

export function PendingClipReview({
  ctx,
  job,
  slot,
  title,
  back,
  notices,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
  title: string;
  back: () => void;
  notices: ReactNode;
}) {
  const revisionId = job.request.referenceRevisionId;
  const { data: guide } = useQuery(
    ctx.jobs.referencePreview.queryOptions({
      input:
        revisionId === undefined
          ? skipToken
          : { projectId: ctx.projectId, revisionId },
      retry: false,
      networkMode: "always",
    })
  );
  const reference =
    revisionId === undefined
      ? undefined
      : clipReference(ctx.generationRecords, revisionId);
  const source = reference
    ? `${reference.name} ${reference.revision}`
    : "the approved Revision";
  const options = motionClipOptions(job.request.motion);
  const count = options?.frames ?? 8;
  const phase = pendingPhase(job, slot);
  const startedAt = jobStartedAt(job);
  const preset = jobPreset(job);
  const poses = useMotionGuide(guide, preset);
  const cells = playbackPlans[count];
  const cell = useGuideCell(count, poses !== undefined);
  return (
    <div className="clip-layout">
      <div className="clip-main">
        {notices}
        <header className="clip-header">
          <div>
            <h2 title={job.request.prompt}>
              {title} · {phase.title}
            </h2>
            <p>{phase.help(title)}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            className="clip-header-link"
            onClick={back}
          >
            ‹ Jobs · {shortJobId(job)}
            {startedAt !== undefined && ` · started ${clockTime(startedAt)}`}
          </Button>
        </header>
        <div className="clip-scene">
          {poses ? (
            <img
              className="clip-guide"
              data-playing
              src={poses[cells[cell] ?? 0]}
              alt="Approved reference silhouette"
            />
          ) : (
            guide !== undefined && <StageGuide key={guide} src={guide} />
          )}
          <output className="clip-stage-label" data-tone="drawing">
            <strong>{phase.label}</strong>{" "}
            <span>
              {poses && preset
                ? `a grey guide plays ${preset.label} until the real frames arrive`
                : "a grey guide holds the spot until the real frames arrive"}
            </span>
          </output>
        </div>
        <ClipTransport
          playing
          cell={poses && cell}
          count={count}
          loop={options?.plays !== "once"}
        />
        <section className="clip-frames" aria-label="Frames">
          <div className="clip-frames-heading">
            <h3>Frames</h3>
            <p>{count} frames planned from 4 drawn poses</p>
          </div>
          <ol className="clip-preview-strip" aria-label="Planned frames">
            {cells.map((pose, index) => (
              <li key={index}>
                <span className="clip-frame-tile">
                  {guide !== undefined && (
                    <img
                      className="clip-guide"
                      src={poses?.[pose] ?? guide}
                      alt=""
                    />
                  )}
                </span>
                <span className="clip-frame-caption">
                  <span>
                    F{index + 1}
                    {preset?.label === "Walk" &&
                      walkKeyframes[pose] &&
                      cells[index - 1] !== pose &&
                      " ◆"}
                  </span>
                  <span aria-hidden="true">···</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <aside className="clip-inspector" aria-label="Clip generation progress">
        <ClipProgress
          phase={phase}
          title={title}
          source={source}
          count={count}
          startedAt={startedAt}
        />
        <div className="clip-pending-actions">
          <p>
            You can keep working. When {title} is ready it opens here and the
            list shows what needs you.
          </p>
          <CancelJob
            jobs={ctx.jobs}
            projectId={ctx.projectId}
            job={job}
            label="Cancel"
            variant="quiet"
          />
        </div>
      </aside>
    </div>
  );
}
