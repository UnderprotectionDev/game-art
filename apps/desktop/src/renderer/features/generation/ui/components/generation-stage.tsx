import { targetSizeSchema } from "@gameartcraft/contracts";
import type {
  Candidate,
  GenerationJob,
  Project,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { CSSProperties, ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { playbackPlans } from "../../../animations/ui/clip-frame-state";
import {
  MotionGuide,
  useMotionGuide,
} from "../../../animations/ui/motion-guide";
import type { MotionPreset } from "../../../animations/ui/motion-presets";
import { jobTitle, shortJobId } from "../../../jobs/ui/job-view-model";
import type { JobOpenRequest } from "../../../jobs/ui/job-view-model";
import { RetrySlotAction } from "../../../jobs/ui/retry-slot";
import type { PreparedPreviewContext } from "../../../jobs/ui/workspace/prepared-preview";
import type { ComposerDraftState } from "../forms/use-generation-form";
import type { generationAvailability } from "../generation-availability";
import { sessionMessages } from "./generation-capabilities";
import { EditRevisionPreview } from "./generation-edit-preview";
import type { ComposerReference } from "./generation-reference";
import { dimensions } from "./generation-settings-fields";
import {
  CandidateImage,
  PreviewToolbar,
  useCandidateImage,
} from "./generation-stage-preview";
import type { View } from "./generation-stage-preview";
import { hasApprovedRevision, waitingDraft } from "./motion-banners";

type Slot = GenerationJob["slots"][number];
type Jobs = CoreQueryUtils["jobs"];

type Availability = ReturnType<typeof generationAvailability>;

/** The stage's connection row: why generation is blocked, that the draft is
 * kept, and the one way back to AI Connection. */
function ConnectionAlert({
  availability,
  openConnection,
}: {
  availability: Availability;
  openConnection?: () => void;
}) {
  // A running check is not a problem yet; the submit hint names it.
  if (
    availability === "verified" ||
    availability === "firstGeneration" ||
    availability === "checking"
  ) {
    return null;
  }
  return (
    <div className="composer-edit-alert">
      <div>
        <strong>{sessionMessages[availability]}</strong>
        <p>Your draft is kept. Nothing is sent until you generate again.</p>
      </div>
      {openConnection && (
        <Button size="compact" variant="secondary" onClick={openConnection}>
          Open AI Connection
        </Button>
      )}
    </div>
  );
}

const slotLabels: Record<Slot["status"], string> = {
  waiting: "queued",
  running: "drawing",
  candidateAwaitingTurn: "ready to review",
  succeeded: "ready",
  candidateTurnIncomplete: "image saved",
  preparationFailed: "prep failed",
  failed: "failed",
  unknown: "unknown",
  cancelled: "cancelled",
};

function slotCandidate(slot: Slot) {
  return slot.attempts.at(-1)?.candidate ?? undefined;
}

function Thumbnail({
  jobs,
  projectId,
  jobId,
  candidate,
}: {
  jobs: Jobs;
  projectId: string;
  jobId: string;
  candidate: Candidate;
}) {
  const preview = useCandidateImage(jobs, projectId, jobId, candidate);
  return preview.data === undefined ? (
    <span>{preview.isError ? "Unavailable" : "Loading"}</span>
  ) : (
    <img src={preview.data} alt="" />
  );
}

function CandidateStrip({
  jobs,
  projectId,
  job,
  selected,
  select,
  history,
  openJob,
  canGenerate,
}: {
  jobs: Jobs;
  projectId: string;
  job: GenerationJob;
  selected?: string;
  select: (id: string) => void;
  history: readonly GenerationJob[];
  openJob: (id: string) => void;
  canGenerate: boolean;
}) {
  return (
    <div className="composer-strip">
      <ol aria-label="Candidate slots">
        {job.slots.map((slot) => {
          const number = String(slot.ordinal).padStart(2, "0");
          const candidate = slotCandidate(slot);
          const attempt = slot.attempts.at(-1);
          const label =
            job.paused && slot.status === "waiting"
              ? "not sent"
              : slotLabels[slot.status];
          return (
            <li key={slot.id} data-status={slot.status}>
              {candidate ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="composer-slot"
                  aria-pressed={selected === slot.id}
                  aria-label={`Candidate ${number} · ${slotLabels[slot.status]}`}
                  onClick={() => {
                    select(slot.id);
                  }}
                >
                  <Thumbnail
                    jobs={jobs}
                    projectId={projectId}
                    jobId={job.id}
                    candidate={candidate}
                  />
                </Button>
              ) : (
                <div className="composer-slot">
                  <span>{label}</span>
                  {slot.retryEligible && attempt && (
                    <RetrySlotAction
                      compact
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
                </div>
              )}
              <span title={label}>
                {number}
                {candidate && slot.status !== "succeeded" && (
                  <small>{slotLabels[slot.status]}</small>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {history.length > 0 && (
        <section aria-label="Earlier jobs" className="composer-history">
          <h3>Earlier from this form</h3>
          <div>
            {history.map((earlier) => {
              const candidate = earlier.slots.map(slotCandidate).find(Boolean);
              return (
                <div key={earlier.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="composer-slot"
                    aria-label={`View earlier job: ${earlier.request.prompt}`}
                    title={earlier.request.prompt}
                    onClick={() => {
                      openJob(earlier.id);
                    }}
                  >
                    {candidate ? (
                      <Thumbnail
                        jobs={jobs}
                        projectId={projectId}
                        jobId={earlier.id}
                        candidate={candidate}
                      />
                    ) : (
                      "Job"
                    )}
                  </Button>
                  <span>{shortJobId(earlier)}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function WaitingSlots({
  count,
  label,
  source,
}: {
  count: number;
  label: string;
  source?: ComposerReference;
}) {
  return (
    <div className="composer-strip">
      <ol aria-label="Candidate slots">
        {source?.data !== undefined && (
          <li>
            <div className="composer-slot composer-source-slot">
              <img src={source.data} alt="" />
            </div>
            <span>Source</span>
          </li>
        )}
        {Array.from({ length: count }, (_, index) =>
          String(index + 1).padStart(2, "0")
        ).map((number) => (
          <li key={number}>
            <div className="composer-slot">
              <span>{label}</span>
            </div>
            <span>{number}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function EditStage({
  draft,
  availability,
  openConnection,
  jobs,
  projectId,
  generationRecords,
}: {
  draft: ComposerDraftState;
  availability: Availability;
  openConnection?: () => void;
  jobs: Jobs;
  projectId: string;
  generationRecords: Project["generationRecords"];
}) {
  const { source, settings } = draft;
  return (
    <section className="composer-stage" aria-label="AI Edit preview">
      <header className="composer-stage-header">
        <div>
          <h2>{source ? `Edit ${source.name} · draft` : "AI Edit · draft"}</h2>
          <p>1 Candidate</p>
        </div>
        <output>Not sent</output>
      </header>
      <ConnectionAlert
        availability={availability}
        openConnection={openConnection}
      />
      <EditRevisionPreview
        key={source?.revisionId}
        source={source}
        target={settings.targetSize}
        hd={settings.artType === "hd"}
        jobs={jobs}
        projectId={projectId}
        generationRecords={generationRecords}
      />
      <WaitingSlots count={draft.count} label="not sent" source={source} />
    </section>
  );
}

function unsentLabel(job: GenerationJob) {
  const count = job.slots.filter((slot) => slot.status === "waiting").length;
  return `${count} ${count === 1 ? "slot" : "slots"} not sent`;
}

function stageStatus(job: GenerationJob, failed: number) {
  if (job.verifiedCount === 0 && job.canCancel) {
    return job.paused ? unsentLabel(job) : "Waiting for first candidate";
  }
  return `${job.verifiedCount} of ${job.slots.length} ready${failed ? ` · ${failed} failed` : ""}`;
}

// Cancelling lives in the Jobs detail; the stage only links there.
function JobStageHeader({
  job,
  openJob,
  ready,
  previous,
  toReview,
  reviewed,
}: {
  toReview: boolean;
  reviewed: boolean;
  job: GenerationJob;
  openJob: (id: string, mode?: JobOpenRequest["mode"]) => void;
  ready: boolean;
  previous: boolean;
}) {
  const hd = job.request.settings?.artType === "hd";
  const target = dimensions(job.request.settings?.targetSize ?? null);
  const failed = job.slots.filter(
    (slot) => slot.status === "failed" || slot.status === "preparationFailed"
  ).length;
  const unknown = job.slots.some((slot) => slot.status === "unknown");
  const status = stageStatus(job, failed);
  return (
    <header className="composer-stage-header">
      <div>
        <h2 title={job.request.prompt}>{job.request.prompt}</h2>
        <p>
          {previous && "Previous job · "}
          {shortJobId(job)} · {hd ? "HD" : "pixel art"} · {target} ·{" "}
          {job.slots.length}{" "}
          {job.slots.length === 1 ? "candidate" : "candidates"}
        </p>
      </div>
      <output
        data-warning={failed > 0 || unknown}
        data-ready={job.succeededCount === job.slots.length}
      >
        {status}
        {unknown && " · Outcome unknown"}
      </output>
      <Button
        type="button"
        variant={toReview ? "default" : "secondary"}
        data-next={toReview ? true : undefined}
        data-next-step={toReview ? "" : undefined}
        size="compact"
        onClick={() => {
          openJob(job.id, ready ? "review" : "detail");
        }}
      >
        {ready && !reviewed ? "Review candidates" : "View job"}
      </Button>
    </header>
  );
}

function WaitingStage({ job, target }: { job: GenerationJob; target: string }) {
  const { settings } = job.request;
  let title = "No candidate is available for this job.";
  let text = "Open Jobs to inspect the attempts.";
  if (job.paused) {
    title = `${unsentLabel(job)}.`;
    text = "Open Jobs and choose Continue to send.";
  } else if (job.canCancel) {
    title = "The first candidate opens here when it’s ready.";
    text = "You can leave this screen while the job runs.";
  }
  return (
    <>
      <div className="composer-image-canvas">
        <div className="composer-placeholder" data-matte="checker">
          <span>
            {target} ·{" "}
            {settings?.transparentBackground === true
              ? "transparent requested"
              : "any background"}
          </span>
        </div>
        <strong>{title}</strong>
        <p>{text}</p>
      </div>
      <div className="composer-stage-meta">
        <span>
          {job.slots.length} candidate slots · {target}
        </span>
      </div>
    </>
  );
}

function decisionOn(
  { resultId }: { resultId: string },
  { generationRecords, setAside }: Decisions
) {
  if (
    generationRecords.some(
      ({ approvedCandidateResultId }) => approvedCandidateResultId === resultId
    )
  ) {
    return "Approved";
  }
  return setAside.has(resultId) ? "Set aside" : undefined;
}

interface Decisions {
  generationRecords: Project["generationRecords"];
  setAside: ReadonlySet<string>;
}

function JobStage({
  job,
  previous,
  decisions,
  toReview,
  jobs,
  previewContext,
  projectId,
  canGenerate,
  history,
  availability,
  openJob,
  openConnection,
}: {
  job: GenerationJob;
  previous: boolean;
  decisions: Decisions;
  toReview: boolean;
  jobs: Jobs;
  previewContext: PreparedPreviewContext;
  projectId: string;
  canGenerate: boolean;
  history: readonly GenerationJob[];
  availability: Availability;
  openJob: (id: string, mode?: JobOpenRequest["mode"]) => void;
  openConnection?: () => void;
}) {
  const { settings } = job.request;
  const hd = settings?.artType === "hd";
  const target = dimensions(settings?.targetSize ?? null);
  const store = useCreateStore<View>({
    image: hd ? "source" : "prepared",
    zoom: "fit",
    grid: true,
    matte: "checker",
  });
  const view = useSelector(store);
  const update = (value: Partial<View>) => {
    store.setState((current) => ({ ...current, ...value }));
  };
  const activeSlot =
    job.slots.find(
      (slot) => slot.id === view.slotId && slotCandidate(slot) !== undefined
    ) ?? job.slots.find(slotCandidate);
  const candidate = activeSlot && slotCandidate(activeSlot);
  const savedWithLock = activeSlot?.attempts.at(-1)?.preparation === "locked";
  const canPrepare = hd
    ? Boolean(settings?.targetSize)
    : targetSizeSchema.safeParse(settings?.targetSize).success;
  return (
    <section className="composer-stage" aria-label="Generation Jobs">
      <JobStageHeader
        job={job}
        openJob={openJob}
        ready={candidate !== undefined}
        previous={previous}
        toReview={toReview && !previous}
        reviewed={
          !job.canCancel &&
          waitingDraft(
            [job],
            decisions.generationRecords,
            decisions.setAside
          ) === null
        }
      />
      <ConnectionAlert
        availability={availability}
        openConnection={openConnection}
      />
      {candidate !== undefined && activeSlot !== undefined ? (
        <CandidateImage
          key={candidate.resultId}
          candidate={candidate}
          job={job}
          jobs={jobs}
          previewContext={previewContext}
          view={view}
          update={update}
          ordinal={activeSlot.ordinal}
          savedWithLock={savedWithLock}
          canPrepare={canPrepare}
          decision={decisionOn(candidate, decisions)}
        />
      ) : (
        <>
          <PreviewToolbar
            view={view}
            update={update}
            hd={hd}
            target={target}
            canInspect={false}
            canPrepare={false}
          />
          <WaitingStage job={job} target={target} />
        </>
      )}
      <CandidateStrip
        jobs={jobs}
        projectId={projectId}
        job={job}
        selected={activeSlot?.id}
        select={(slotId) => {
          update({ slotId });
        }}
        history={history}
        openJob={openJob}
        canGenerate={canGenerate}
      />
    </section>
  );
}

interface TargetStyle extends CSSProperties {
  "--target-ratio": number;
}

function targetStyle(
  size: ComposerDraftState["settings"]["targetSize"]
): TargetStyle | undefined {
  return size === null
    ? undefined
    : { "--target-ratio": size.width / size.height };
}

/** The generated image that has to be approved before a clip can start. */
function WaitingDraftImage({
  jobs,
  projectId,
  draft,
}: {
  jobs: Jobs;
  projectId: string;
  draft: NonNullable<ReturnType<typeof waitingDraft>>;
}) {
  const { job, candidate } = draft;
  return (
    <figure>
      <div className="composer-motion-image" data-draft>
        <Thumbnail
          jobs={jobs}
          projectId={projectId}
          jobId={job.id}
          candidate={candidate}
        />
      </div>
      <figcaption>{jobTitle(job)} · draft · waiting for approval</figcaption>
    </figure>
  );
}

function MotionTiming({
  preset,
  figure,
  frames,
}: {
  preset?: MotionPreset;
  figure?: string;
  frames: 4 | 6 | 8;
}) {
  const guide = useMotionGuide(figure, preset);
  return (
    <div
      className="composer-motion-timing"
      data-empty={preset === undefined ? true : undefined}
    >
      <span>
        {guide === undefined ? (
          figure !== undefined && <img src={figure} alt="" />
        ) : (
          <MotionGuide poses={guide} cells={playbackPlans[frames]} />
        )}
      </span>
      <div>
        <h4>{preset ? `${preset.label} timing` : "No timing guide"}</h4>
        <p>
          {preset
            ? "A gray guide plays the preset before you spend a request. Pick another preset to see its timing."
            : "Custom motions have no gray guide. You check the motion when the clip starts playing."}
        </p>
      </div>
    </div>
  );
}

type PictureSize = ComposerDraftState["settings"]["targetSize"];

/** A clip has the size of its character, unless no clip can be that large. */
function OtherSize({
  character,
  clip,
}: {
  character?: PictureSize;
  clip: PictureSize;
}) {
  return (
    character &&
    Math.max(character.width, character.height) !== clip?.width && (
      <p className="composer-motion-size">
        Your character is {dimensions(character)}. Clips can be 16 to 128 pixels
        wide, so this one is {dimensions(clip)} and the pixels won’t match.
      </p>
    )
  );
}

function EmptyStage({
  draft,
  unapproved,
  waiting,
  listingError,
  availability,
  openConnection,
}: {
  draft: ComposerDraftState;
  /** The project has no approved image to start from. */
  unapproved: boolean;
  /** The draft image that waits for approval, when there is one. */
  waiting: ReactNode;
  listingError: boolean;
  availability: Availability;
  openConnection?: () => void;
}) {
  const { targetSize, transparentBackground } = draft.settings;
  const target = `${dimensions(targetSize)}${transparentBackground ? " · transparent" : ""}`;
  return (
    <section
      className="composer-stage composer-empty"
      aria-label="Generation Jobs"
    >
      <header className="composer-stage-header">
        <div>
          <h2 className={draft.mode === "motion" ? "sr-only" : undefined}>
            {draft.mode === "motion" ? "Motion preview" : "Stage"}
          </h2>
        </div>
      </header>
      {draft.mode !== "motion" && (
        <ConnectionAlert
          availability={availability}
          openConnection={openConnection}
        />
      )}
      {listingError && <p role="alert">Generation job journal unavailable.</p>}
      {draft.mode === "motion" ? (
        <section
          className="composer-motion-reference"
          aria-label="Motion reference preview"
        >
          <div className="composer-motion-reference-heading">
            <h3>Starts from</h3>
            {draft.source && !draft.source.unavailable && <span>approved</span>}
            {unapproved && <span data-tone="warning">not approved</span>}
          </div>
          {draft.source ? (
            <figure>
              {draft.source.data !== undefined && (
                <div className="composer-motion-image">
                  <img
                    alt="Approved character Revision"
                    src={draft.source.data}
                  />
                </div>
              )}
              <figcaption>
                {draft.source.name}
                {draft.source.detail !== undefined &&
                  ` · ${draft.source.detail}`}
              </figcaption>
            </figure>
          ) : (
            (waiting ?? (
              <p className="composer-motion-reference-empty">
                {unapproved
                  ? "No approved image to draw from yet."
                  : "Pick a character to animate."}
              </p>
            ))
          )}
          <dl>
            <div>
              <dt>Size</dt>
              <dd>{dimensions(targetSize)} per pose</dd>
            </div>
            <div>
              <dt>Palette</dt>
              <dd>{draft.paletteName ?? "Approved Revision colors"}</dd>
            </div>
            <div>
              <dt>Background</dt>
              <dd>Transparent</dd>
            </div>
          </dl>
          <OtherSize character={draft.source?.size} clip={targetSize} />
          <MotionTiming
            preset={draft.motionPreset}
            figure={draft.figure}
            frames={draft.motionFrames ?? 8}
          />
        </section>
      ) : (
        <div className="composer-image-canvas" data-matte="dark">
          <div className="composer-placeholder" style={targetStyle(targetSize)}>
            {target}
          </div>
          <p>Candidates appear here after you generate.</p>
        </div>
      )}
    </section>
  );
}

export function GenerationStage({
  draft,
  job,
  listing,
  jobs,
  previewContext,
  projectId,
  availability,
  canGenerate,
  openJob,
  openConnection,
  listingError,
  generationRecords,
  setAside,
}: {
  draft: ComposerDraftState;
  job?: GenerationJob;
  listing: readonly GenerationJob[];
  jobs: Jobs;
  previewContext: PreparedPreviewContext;
  projectId: string;
  availability: Availability;
  canGenerate: boolean;
  openJob: (id: string, mode?: JobOpenRequest["mode"]) => void;
  openConnection?: () => void;
  listingError: boolean;
  generationRecords: Project["generationRecords"];
  setAside: ReadonlySet<string>;
}) {
  if (draft.mode === "edit" && !draft.pending && !job) {
    return (
      <EditStage
        draft={draft}
        jobs={jobs}
        projectId={projectId}
        generationRecords={generationRecords}
        availability={availability}
        openConnection={openConnection}
      />
    );
  }
  // The list beside a motion form already holds its jobs, and the narrow
  // inspector has no room for a sheet.
  const motion = draft.mode === "motion";
  if (job && !draft.pending && !motion) {
    return (
      <JobStage
        key={job.id}
        job={job}
        previous={draft.submittedJobId !== job.id}
        toReview={draft.toReview === true}
        decisions={{ generationRecords, setAside }}
        jobs={jobs}
        previewContext={previewContext}
        projectId={projectId}
        canGenerate={canGenerate}
        history={listing
          .filter(
            ({ id, request }) => id !== job.id && request.motion === undefined
          )
          .slice(0, 3)}
        availability={availability}
        openJob={openJob}
        openConnection={openConnection}
      />
    );
  }
  if (draft.pending && !motion) {
    return (
      <section className="composer-stage" aria-label="Generation Jobs">
        <header className="composer-stage-header">
          <div>
            <h2>{draft.prompt}</h2>
            <p>
              Awaiting job acceptance · {dimensions(draft.settings.targetSize)}{" "}
              · {draft.count} candidates
            </p>
          </div>
        </header>
        <div className="composer-toolbar" />
        <div className="composer-image-canvas" data-matte="checker">
          <output>Starting generation…</output>
        </div>
        <div className="composer-stage-meta">
          <span>Draft kept</span>
        </div>
        <WaitingSlots count={draft.count} label="waiting" />
      </section>
    );
  }
  const unapproved = !hasApprovedRevision(generationRecords);
  const waiting = unapproved
    ? waitingDraft(listing, generationRecords, setAside)
    : null;
  return (
    <EmptyStage
      unapproved={unapproved}
      waiting={
        waiting && (
          <WaitingDraftImage
            jobs={jobs}
            projectId={projectId}
            draft={waiting}
          />
        )
      }
      draft={draft}
      listingError={listingError}
      availability={availability}
      openConnection={openConnection}
    />
  );
}
