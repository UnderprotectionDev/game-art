import { targetSizeSchema } from "@gameartcraft/contracts";
import type { GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { Store } from "@tanstack/react-store";
import { useSelector } from "@tanstack/react-store";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import type { ReactNode } from "react";

import { useCandidateImage } from "../../../generation/ui/components/generation-stage-preview";
import { ImageViewer } from "../../../image-viewer/ui/image-viewer";
import {
  latestAttempt,
  pixelTarget,
  pngInvalid,
  shortCandidateId,
  slotCandidate,
  slotName,
  slotNames,
  trayStatus,
  turnFact,
  turnSummary,
} from "../job-view-model";
import type { Candidate, JobCounts, Slot } from "../job-view-model";
import { fittingZoom, usePreparedPreview } from "./prepared-preview";
import { Spinner, SlotThumb, thumbState } from "./slot-thumb";
import type { JobsContext } from "./types";

export interface StageView {
  image: "prepared" | "source";
  zoom: number | null;
}

const pixelZooms = [1, 4, 8, 12];

export function CandidateChip({
  slot,
  candidate,
  suffix,
}: {
  slot: Slot;
  candidate: Candidate;
  suffix?: string;
}) {
  const turn = turnFact(slot);
  const turnBadge = turnSummary(slot);
  return (
    <span className="jobs-stage-chip">
      <b>
        {slotName(slot)} · {shortCandidateId(candidate)}
        {suffix !== undefined && ` · ${suffix}`}
      </b>
      <span className="jobs-badge" data-tone="review">
        PNG checked
      </span>
      {turnBadge !== undefined && (
        <span className="jobs-badge" data-tone={turn.tone}>
          turn {turnBadge}
        </span>
      )}
    </span>
  );
}

export function ActualPreview({
  src,
  width,
  height,
  scale = 1,
}: {
  src: string;
  width: number;
  height: number;
  scale?: number;
}) {
  const label = `Prepared preview at ${scale}:1`;
  return scale === 1 ? (
    <div style={{ width, height }}>
      <ImageViewer
        canvasOnly
        fixedZoom
        initialZoom={1}
        src={src}
        identity={src}
        label={label}
        canvasLabel={label}
        width={width}
        height={height}
      />
    </div>
  ) : (
    <img src={src} alt={label} width={width * scale} height={height * scale} />
  );
}

function ActualSizes({
  src,
  width,
  height,
  scales,
}: {
  src: string;
  width: number;
  height: number;
  scales: number[];
}) {
  return (
    <div className="jobs-actual" aria-label="Actual size">
      {scales.map((scale) => (
        <figure key={scale}>
          <ActualPreview
            src={src}
            width={width}
            height={height}
            scale={scale}
          />
          <figcaption>{scale === 1 ? "1:1" : `${scale}×`}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function candidateStageStatus(
  prepared: boolean,
  unsupported: boolean,
  failed: boolean
) {
  if (prepared && unsupported) {
    return (
      <p role="alert" className="jobs-stage-status">
        Target size is unsupported. Choose Source to inspect the saved image.
      </p>
    );
  }
  if (failed) {
    return (
      <p role="alert" className="jobs-stage-status">
        {prepared
          ? "Prepared preview unavailable. Choose Source to inspect the saved image."
          : "Candidate preview unavailable."}
      </p>
    );
  }
  return (
    <output className="jobs-stage-status">
      {prepared ? "Preparing target preview…" : "Loading candidate…"}
    </output>
  );
}

function CandidateStage({
  ctx,
  job,
  slot,
  candidate,
  viewStore,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
  candidate: Candidate;
  viewStore: Store<StageView>;
}) {
  const view = useSelector(viewStore);
  const target = pixelTarget(job);
  const prepared = view.image === "prepared" && target !== undefined;
  const source = useCandidateImage(ctx.jobs, ctx.projectId, job.id, candidate);
  const { preview, query } = usePreparedPreview(
    ctx,
    candidate,
    target,
    prepared
  );
  const zoom = view.zoom ?? (target ? fittingZoom(target, 400, pixelZooms) : 1);
  const src = prepared ? preview?.targetPng : source.data;
  let image: ReactNode = candidateStageStatus(
    prepared,
    !targetSizeSchema.safeParse(target).success,
    prepared ? query.isError : source.isError
  );
  if (src !== undefined && prepared && !query.isError) {
    image =
      zoom === 1 ? (
        <ImageViewer
          canvasOnly
          fixedZoom
          initialZoom={1}
          label="Prepared candidate"
          canvasLabel="Prepared candidate"
          identity={src}
          src={src}
          {...target}
        />
      ) : (
        <img
          className="jobs-stage-image"
          src={src}
          alt="Prepared candidate"
          width={target.width * zoom}
          height={target.height * zoom}
        />
      );
  } else if (src !== undefined && !prepared && !source.isError) {
    image = (
      <img
        className="jobs-stage-image"
        data-fit
        src={src}
        alt="Verified candidate"
      />
    );
  }
  return (
    <div className="jobs-stage" data-matte="checker">
      {image}
      <CandidateChip slot={slot} candidate={candidate} />
      {target && (
        <Toolbar aria-label="Stage zoom" className="jobs-stage-zoom">
          {pixelZooms.map((value) => (
            <ToolbarButton
              key={value}
              aria-pressed={prepared && zoom === value}
              disabled={!prepared}
              onClick={() => {
                viewStore.setState((state) => ({ ...state, zoom: value }));
              }}
            >
              {value}×
            </ToolbarButton>
          ))}
        </Toolbar>
      )}
      {prepared && preview !== undefined && (
        <ActualSizes
          src={preview.targetPng}
          width={target.width}
          height={target.height}
          scales={Math.max(target.width, target.height) <= 48 ? [1, 2] : [1]}
        />
      )}
      {target && (
        <Toolbar aria-label="Stage image" className="jobs-stage-images">
          <ToolbarButton
            aria-pressed={prepared}
            onClick={() => {
              viewStore.setState((state) => ({ ...state, image: "prepared" }));
            }}
          >
            Prepared {target.width} × {target.height}
          </ToolbarButton>
          <ToolbarButton
            aria-pressed={!prepared}
            onClick={() => {
              viewStore.setState((state) => ({ ...state, image: "source" }));
            }}
          >
            Source {candidate.width} × {candidate.height}
          </ToolbarButton>
        </Toolbar>
      )}
    </div>
  );
}

interface StateMessage {
  icon: ReactNode;
  title: string;
  text: string;
}

function stateMessage(
  job: GenerationJob,
  slot: Slot,
  counts: JobCounts,
  paused: boolean
): StateMessage {
  const name = slotName(slot);
  const attempt = latestAttempt(slot);
  const kept =
    counts.candidates.length > 0
      ? ` The verified PNGs from ${slotNames(counts.candidates)} remain unchanged.`
      : "";
  switch (thumbState(job, slot, paused)) {
    case "running": {
      return slot.attempts.length > 1
        ? {
            icon: <Spinner />,
            title: `Retrying ${name}`,
            text: `Attempt ${slot.attempts.length} is running.${kept}`,
          }
        : {
            icon: <Spinner />,
            title: `Drawing ${name}`,
            text: "Request sent. The PNG is checked as soon as it is saved.",
          };
    }
    case "stopping": {
      return {
        icon: <Spinner />,
        title: `Stopping ${name}`,
        text: "Request sent · awaiting result. Nothing new is sent for this job.",
      };
    }
    case "waiting": {
      return {
        icon: name,
        title: `${name} is queued`,
        text: "It is sent after the running slot finishes. No AI request used so far.",
      };
    }
    case "paused": {
      return {
        icon: "⏸",
        title: `${name} is waiting`,
        text: "Not sent while the usage limit is active. No AI request used so far.",
      };
    }
    case "cancelled": {
      return {
        icon: "–",
        title: `${name} was cancelled`,
        text: "Cancelled before a PNG was saved. There is no Candidate to approve.",
      };
    }
    case "unknown": {
      return {
        icon: "?",
        title: "Request outcome unknown",
        text: "The app could not confirm whether the AI completed this request. No verified PNG is available.",
      };
    }
    case "invalid": {
      return {
        icon: "!",
        title: "PNG unavailable",
        text: "The turn completed, but the expected PNG could not be verified. There is no Candidate to approve.",
      };
    }
    case "failed":
    case "image": {
      break;
    }
    default: {
      break;
    }
  }
  if (attempt?.terminal === "toolUnavailable") {
    return {
      icon: "×",
      title: "Image tool unavailable",
      text: `The image tool was not available for this request. No verified PNG was produced for ${name}.`,
    };
  }
  if (attempt?.terminal === "usageLimit") {
    return {
      icon: "!",
      title: "Stopped at the usage limit",
      text: `No verified PNG was produced for ${name}.`,
    };
  }
  if (attempt?.terminal === "timeout") {
    return {
      icon: "!",
      title: "Turn timed out",
      text: `No verified PNG was produced for ${name}.`,
    };
  }
  if (attempt?.terminal === "interrupted") {
    return {
      icon: "!",
      title: "Turn cut off",
      text: `The AI stopped before returning a PNG for ${name}. No verified PNG was produced.`,
    };
  }
  return {
    icon: "×",
    title: "Image tool failed",
    text: `The AI returned an explicit failure. No verified PNG was produced for ${name}.`,
  };
}

export function JobStage({
  ctx,
  job,
  slot,
  counts,
  viewStore,
  actions,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
  counts: JobCounts;
  viewStore: Store<StageView>;
  /** Actions for a slot without a PNG, shown under its message. */
  actions?: ReactNode;
}) {
  const candidate = slotCandidate(slot);
  if (candidate) {
    return (
      <CandidateStage
        key={candidate.resultId}
        ctx={ctx}
        job={job}
        slot={slot}
        candidate={candidate}
        viewStore={viewStore}
      />
    );
  }
  const message = stateMessage(job, slot, counts, ctx.paused);
  const state = thumbState(job, slot, ctx.paused);
  return (
    <div className="jobs-stage jobs-stage-message" data-state={state}>
      <span aria-hidden="true" className="jobs-state-icon">
        {message.icon}
      </span>
      <h3>{message.title}</h3>
      <p>{message.text}</p>
      {actions !== undefined && (
        <div className="jobs-stage-actions">{actions}</div>
      )}
      {slot.attempts.length > 0 && (
        <span className="jobs-state-meta">
          {slotName(slot)} · Attempt {slot.attempts.length}
        </span>
      )}
    </div>
  );
}

function trayNote(job: GenerationJob, counts: JobCounts, review: boolean) {
  const unsent = counts.waiting;
  const missing = job.slots.filter((slot) => !slotCandidate(slot));
  if (job.cancelRequested && job.canCancel) {
    const parts = [
      counts.running.length > 0 ? `${slotNames(counts.running)} stopping` : "",
      unsent.length + counts.cancelled.length > 0
        ? `${slotNames([...unsent, ...counts.cancelled])} cancelled`
        : "",
    ];
    return parts.filter(Boolean).join(" · ");
  }
  if (unsent.length > 0) {
    return `${slotNames(unsent)} not sent`;
  }
  if (counts.unknown.length > 0) {
    return `${slotNames(counts.unknown)} need${counts.unknown.length === 1 ? "s" : ""} your call`;
  }
  if (review && missing.length > 0) {
    return `${slotNames(missing)} ${missing.length === 1 ? "has" : "have"} no PNG to approve`;
  }
  return `${counts.candidates.length} ${counts.candidates.length === 1 ? "PNG" : "PNGs"} checked`;
}

function TrayTitle({ slot }: { slot: Slot }) {
  const candidate = slotCandidate(slot);
  const attempt = latestAttempt(slot);
  if (candidate) {
    return (
      <b>
        {slotName(slot)} <span>{shortCandidateId(candidate)}</span>
      </b>
    );
  }
  if (slot.status === "running" && slot.attempts.length > 1) {
    return (
      <b>
        {slotName(slot)} · Attempt {slot.attempts.length}
      </b>
    );
  }
  if (slot.status === "unknown") {
    return <b>{slotName(slot)} unknown</b>;
  }
  if (
    slot.status === "failed" ||
    slot.status === "preparationFailed" ||
    pngInvalid(slot)
  ) {
    let label = "tool error";
    if (pngInvalid(slot)) {
      label = "PNG error";
    } else if (attempt?.terminal === "failed") {
      label = "failed";
    } else if (attempt?.terminal === "interrupted") {
      label = "cut off";
    }
    return (
      <b>
        {slotName(slot)} <span data-tone="danger">{label}</span>
      </b>
    );
  }
  return <b>{slotName(slot)}</b>;
}

function TrayStatus({
  slot,
  paused,
  stopping,
}: {
  slot: Slot;
  paused: boolean;
  stopping: boolean;
}) {
  const status = trayStatus(slot, paused);
  if (stopping && slot.status === "running") {
    status.label = "Stopping…";
  }
  if (status.png) {
    return (
      <span className="jobs-tray-status" data-tone={status.tone}>
        PNG ✓ · {status.label}
      </span>
    );
  }
  const failed = status.label === "View error";
  return (
    <span
      className="jobs-tray-status"
      data-tone={status.tone}
      data-strong={failed}
    >
      {status.label}
    </span>
  );
}

export function SlotTray({
  ctx,
  job,
  counts,
  selectedSlotId,
  review,
  onSelect,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  counts: JobCounts;
  selectedSlotId: string;
  review: boolean;
  onSelect: (slotId: string) => void;
}) {
  return (
    <section className="jobs-tray" aria-label="Slots">
      <header>
        <h3>Slots</h3>
        <span>
          {review
            ? "Select a Candidate to inspect or approve"
            : "select one to see its PNG, turn and approval"}
        </span>
        <span className="jobs-tray-note">{trayNote(job, counts, review)}</span>
      </header>
      <ol>
        {job.slots.map((slot) => (
          <li key={slot.id}>
            <Button
              type="button"
              variant="ghost"
              className="jobs-tray-card"
              aria-pressed={slot.id === selectedSlotId}
              aria-label={`Slot ${slot.ordinal}`}
              onClick={() => {
                onSelect(slot.id);
              }}
            >
              <SlotThumb ctx={ctx} job={job} slot={slot} />
              <span className="jobs-tray-text">
                <TrayTitle slot={slot} />
                <TrayStatus
                  slot={slot}
                  paused={ctx.paused}
                  stopping={job.cancelRequested}
                />
              </span>
            </Button>
          </li>
        ))}
      </ol>
    </section>
  );
}
