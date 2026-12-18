import { targetSizeSchema } from "@gameartcraft/contracts";
import type {
  Candidate,
  GenerationJob,
  Project,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { CSSProperties } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { RetrySlotAction } from "../../../jobs/ui/retry-slot";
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

type Slot = GenerationJob["slots"][number];
type Jobs = CoreQueryUtils["jobs"];
type Editing = Pick<CoreQueryUtils["editing"], "previewPixelGrid">;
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
  if (
    availability !== "offline" &&
    availability !== "notVerified" &&
    availability !== "unavailable"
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
  candidateAwaitingTurn: "turn pending",
  succeeded: "ready",
  candidateTurnIncomplete: "turn incomplete",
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
                  <span>{slotLabels[slot.status]}</span>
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
              <span title={slotLabels[slot.status]}>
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
                  <span>{earlier.id.slice(0, 8)}</span>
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
  connectionAvailable,
  openConnection,
  jobs,
  projectId,
  generationRecords,
}: {
  draft: ComposerDraftState;
  connectionAvailable: boolean;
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
      {!connectionAvailable && (
        <div className="composer-edit-alert">
          <strong>
            The AI tool can’t be reached. Your edit draft is kept.
          </strong>
          {openConnection && (
            <Button size="compact" variant="secondary" onClick={openConnection}>
              Open AI Connection
            </Button>
          )}
        </div>
      )}
      <EditRevisionPreview
        key={source?.revisionId}
        source={source}
        target={settings.targetSize}
        jobs={jobs}
        projectId={projectId}
        generationRecords={generationRecords}
      />
      <WaitingSlots count={draft.count} label="not sent" source={source} />
    </section>
  );
}

function ToolCheck() {
  return (
    <div className="composer-tool-check">
      <h3>Checking the image tool</h3>
      <p>The first generation verifies the tool in a real turn.</p>
      <ul>
        <li>Signed in</li>
        <li>Session offers image generation</li>
        <li aria-current="step">Waiting for the image tool</li>
      </ul>
      <p>The tool status is reflected in AI Connection.</p>
    </div>
  );
}

function stageStatus(job: GenerationJob, checking: boolean, failed: number) {
  if (checking) {
    return "Checking image tool";
  }
  if (job.verifiedCount === 0 && job.canCancel) {
    return "Waiting for first candidate";
  }
  return `${job.verifiedCount} of ${job.slots.length} ready${failed ? ` · ${failed} failed` : ""}`;
}

// Cancelling lives in the Jobs detail; the stage only links there.
function JobStageHeader({
  job,
  openJob,
  checking,
  ready,
}: {
  job: GenerationJob;
  openJob: (id: string) => void;
  checking: boolean;
  ready: boolean;
}) {
  const hd = job.request.settings?.artType === "hd";
  const target = dimensions(job.request.settings?.targetSize ?? null);
  const failed = job.slots.filter(
    (slot) => slot.status === "failed" || slot.status === "preparationFailed"
  ).length;
  const unknown = job.slots.some((slot) => slot.status === "unknown");
  const status = stageStatus(job, checking, failed);
  return (
    <header className="composer-stage-header">
      <div>
        <h2 title={job.request.prompt}>{job.request.prompt}</h2>
        <p>
          {job.id.slice(0, 8)} · {hd ? "HD" : "pixel art"} · {target} ·{" "}
          {job.slots.length} candidates
        </p>
      </div>
      <output
        data-warning={failed > 0 || unknown}
        data-ready={job.succeededCount === job.slots.length}
      >
        {status}
        {unknown && " · Outcome unknown"}
      </output>
      {!checking && (
        <Button
          type="button"
          variant="secondary"
          size="compact"
          onClick={() => {
            openJob(job.id);
          }}
        >
          {ready ? "Review candidates" : "View job"}
        </Button>
      )}
    </header>
  );
}

function WaitingStage({
  job,
  checking,
  target,
}: {
  job: GenerationJob;
  checking: boolean;
  target: string;
}) {
  const { settings } = job.request;
  if (checking) {
    return (
      <>
        <div className="composer-image-canvas" data-matte="checker">
          <ToolCheck />
        </div>
        <div className="composer-stage-meta">
          First generation verifies the tool
        </div>
      </>
    );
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
        <strong>
          {job.canCancel
            ? "The first candidate opens here when it’s ready."
            : "No candidate is available for this job."}
        </strong>
        <p>
          {job.canCancel
            ? "You can leave this screen while the job runs."
            : "Open Jobs to inspect the attempts."}
        </p>
      </div>
      <div className="composer-stage-meta">
        <span>
          {job.slots.length} candidate slots · {target}
        </span>
      </div>
    </>
  );
}

function JobStage({
  job,
  jobs,
  editing,
  projectId,
  canGenerate,
  history,
  availability,
  openJob,
  openConnection,
}: {
  job: GenerationJob;
  jobs: Jobs;
  editing: Editing;
  projectId: string;
  canGenerate: boolean;
  history: readonly GenerationJob[];
  availability: Availability;
  openJob: (id: string) => void;
  openConnection?: () => void;
}) {
  const { settings } = job.request;
  const hd = settings?.artType === "hd";
  const target = dimensions(settings?.targetSize ?? null);
  const store = useCreateStore<View>({
    image: hd ? "original" : "prepared",
    zoom: hd ? "fit" : "12",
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
  const checking =
    availability === "firstGeneration" &&
    job.canCancel &&
    job.verifiedCount === 0;
  const canPrepare = hd
    ? Boolean(settings?.targetSize)
    : targetSizeSchema.safeParse(settings?.targetSize).success;
  return (
    <section className="composer-stage" aria-label="Generation Jobs">
      <JobStageHeader
        job={job}
        openJob={openJob}
        checking={checking}
        ready={candidate !== undefined}
      />
      <ConnectionAlert
        availability={availability}
        openConnection={openConnection}
      />
      <PreviewToolbar
        view={view}
        update={update}
        hd={hd}
        target={target}
        canInspect={Boolean(candidate)}
        canPrepare={canPrepare && candidate !== undefined}
      />
      {candidate ? (
        <div className="composer-result">
          <span className="composer-canvas-label">
            {String(activeSlot?.ordinal).padStart(2, "0")} · Inspecting
          </span>
          <CandidateImage
            key={candidate.resultId}
            candidate={candidate}
            job={job}
            jobs={jobs}
            projectId={projectId}
            editing={editing}
            view={view}
            savedWithLock={savedWithLock}
          />
        </div>
      ) : (
        <WaitingStage job={job} checking={checking} target={target} />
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

function EmptyStage({
  draft,
  listingError,
  availability,
  openConnection,
}: {
  draft: ComposerDraftState;
  listingError: boolean;
  availability: Availability;
  openConnection?: () => void;
}) {
  const { targetSize, transparentBackground } = draft.settings;
  const target = `${dimensions(targetSize)}${
    transparentBackground ? " · transparent" : ""
  }`;
  return (
    <section
      className="composer-stage composer-empty"
      aria-label="Generation Jobs"
    >
      <header className="composer-stage-header">
        <div>
          <h2>Stage</h2>
          <p>{target}</p>
        </div>
      </header>
      <ConnectionAlert
        availability={availability}
        openConnection={openConnection}
      />
      {listingError && <p role="alert">Generation job journal unavailable.</p>}
      <div className="composer-image-canvas" data-matte="dark">
        <div className="composer-placeholder" style={targetStyle(targetSize)}>
          {target}
        </div>
        <p>Candidates appear here after you generate.</p>
      </div>
    </section>
  );
}

export function GenerationStage({
  draft,
  job,
  listing,
  jobs,
  editing,
  projectId,
  availability,
  canGenerate,
  openJob,
  openConnection,
  listingError,
  generationRecords,
}: {
  draft: ComposerDraftState;
  job?: GenerationJob;
  listing: readonly GenerationJob[];
  jobs: Jobs;
  editing: Editing;
  projectId: string;
  availability: Availability;
  canGenerate: boolean;
  openJob: (id: string) => void;
  openConnection?: () => void;
  listingError: boolean;
  generationRecords: Project["generationRecords"];
}) {
  if (draft.mode === "edit" && !draft.pending && !job) {
    return (
      <EditStage
        draft={draft}
        jobs={jobs}
        projectId={projectId}
        generationRecords={generationRecords}
        connectionAvailable={
          availability === "verified" || availability === "firstGeneration"
        }
        openConnection={openConnection}
      />
    );
  }
  if (job && !draft.pending) {
    return (
      <JobStage
        key={job.id}
        job={job}
        jobs={jobs}
        editing={editing}
        projectId={projectId}
        canGenerate={canGenerate}
        history={listing.filter((entry) => entry.id !== job.id).slice(0, 3)}
        availability={availability}
        openJob={openJob}
        openConnection={openConnection}
      />
    );
  }
  if (draft.pending) {
    const first = availability === "firstGeneration";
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
          {first ? <ToolCheck /> : <output>Starting generation…</output>}
        </div>
        <div className="composer-stage-meta">
          <span>Draft kept</span>
        </div>
        <WaitingSlots count={draft.count} label="waiting" />
      </section>
    );
  }
  return (
    <EmptyStage
      draft={draft}
      listingError={listingError}
      availability={availability}
      openConnection={openConnection}
    />
  );
}
