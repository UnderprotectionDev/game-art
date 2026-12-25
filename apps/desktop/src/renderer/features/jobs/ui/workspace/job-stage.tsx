import { targetSizeSchema } from "@gameartcraft/contracts";
import type { GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { Store } from "@tanstack/react-store";
import { useSelector } from "@tanstack/react-store";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import type { ReactNode } from "react";

import { useCandidateImage } from "../../../generation/ui/components/generation-stage-preview";
import {
  ActualSizes,
  fitScale,
  pixelZooms,
  ScaledImage,
  previewZoomLabel,
  usePreviewBox,
} from "../../../image-viewer/ui/preview-scale";
import type { PreviewZoom } from "../../../image-viewer/ui/preview-scale";
import {
  approvedCandidateLabel,
  latestAttempt,
  pixelTarget,
  pngInvalid,
  shortCandidateId,
  slotCandidate,
  slotName,
  slotNames,
  trayStatus,
} from "../job-view-model";
import type { Candidate, JobCounts, Slot, Tone } from "../job-view-model";
import { usePreparedPreview } from "./prepared-preview";
import { usePreviewFacts } from "./preview-facts";
import { Spinner, SlotThumb, thumbState } from "./slot-thumb";
import type { JobsContext } from "./types";

export interface StageView {
  image: "prepared" | "source";
  zoom: PreviewZoom;
}

export function CandidateChip({
  slot,
  candidate,
  suffix,
}: {
  slot: Slot;
  candidate: Candidate;
  suffix?: string;
}) {
  return (
    <span className="jobs-stage-chip">
      <b>
        {slotName(slot)} · {shortCandidateId(candidate)}
        {suffix !== undefined && ` · ${suffix}`}
      </b>
    </span>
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
  const source = useCandidateImage(
    ctx.jobs,
    ctx.projectId,
    job.id,
    candidate,
    latestAttempt(slot)?.preparation === "locked"
  );
  const { preview, query } = usePreparedPreview(
    ctx,
    candidate,
    target,
    prepared
  );
  const src = prepared ? preview?.targetPng : source.data;
  const facts = usePreviewFacts(
    candidate,
    job.request.settings,
    prepared ? undefined : src,
    preview
  );
  const { attach, box, dpr } = usePreviewBox();
  const size = preview?.settings.targetSize ?? candidate;
  const hd = job.request.settings?.artType === "hd";
  const fit = fitScale(box, size, dpr, hd);
  const zoom = prepared ? view.zoom : "fit";
  const failed = prepared ? query.isError : source.isError;
  return (
    <div className="jobs-stage jobs-stage-preview" data-matte="checker">
      <div className="jobs-stage-bar">
        <CandidateChip slot={slot} candidate={candidate} />
        <Toolbar aria-label="Stage zoom" className="jobs-stage-zoom">
          {([...(target ? pixelZooms : []), "fit"] as const).map((value) => (
            <ToolbarButton
              key={value}
              aria-pressed={zoom === value}
              disabled={value !== "fit" && !prepared}
              onClick={() => {
                viewStore.setState((state) => ({ ...state, zoom: value }));
              }}
            >
              {previewZoomLabel(value, src === undefined ? undefined : fit, hd)}
            </ToolbarButton>
          ))}
        </Toolbar>
      </div>
      <div className="jobs-stage-middle">
        <div className="jobs-stage-viewport" ref={attach}>
          {src !== undefined && !failed ? (
            <ScaledImage
              className="jobs-stage-image"
              src={src}
              alt={prepared ? "Prepared candidate" : "Source candidate"}
              size={size}
              scale={zoom === "fit" ? fit : zoom}
              dpr={dpr}
              hd={hd}
            />
          ) : (
            candidateStageStatus(
              prepared,
              !targetSizeSchema.safeParse(target).success,
              failed
            )
          )}
        </div>
        {preview && (
          <ActualSizes
            className="jobs-actual"
            src={preview.targetPng}
            size={size}
          />
        )}
      </div>
      <div className="jobs-stage-bar jobs-stage-footer">
        <span>{facts}</span>
        {target && (
          <Toolbar aria-label="Stage image" className="jobs-stage-images">
            <ToolbarButton
              aria-pressed={prepared}
              onClick={() => {
                viewStore.setState((state) => ({
                  ...state,
                  image: "prepared",
                }));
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
    </div>
  );
}

interface StateMessage {
  icon: ReactNode;
  title: string;
  text: string;
}

function unsentText(limited: boolean) {
  return limited
    ? "Not sent while the usage limit is active. No AI request used so far."
    : "Not sent. Choose Continue to send it. No AI request used so far.";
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
        text: unsentText(paused),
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
        text: "Generation completed, but the expected PNG could not be verified. There is no Candidate to approve.",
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
      title: "Generation timed out",
      text: `No verified PNG was produced for ${name}.`,
    };
  }
  if (attempt?.terminal === "interrupted") {
    return {
      icon: "!",
      title: "Generation interrupted",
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
  return counts.unapproved.length > 0
    ? `${counts.unapproved.length} to review`
    : "";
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
  approval,
  aside,
}: {
  slot: Slot;
  paused: boolean;
  stopping: boolean;
  approval: string | null;
  aside: boolean;
}) {
  let status: { label: string; tone: Tone } = trayStatus(slot, paused);
  if (approval !== null) {
    status = { label: approval, tone: "success" };
  } else if (aside) {
    status = { label: "Set aside", tone: "muted" };
  }
  return (
    <span
      className="jobs-tray-status"
      title={approval ?? undefined}
      data-tone={status.tone}
      data-strong={status.label === "View error"}
    >
      {stopping && slot.status === "running" ? "Stopping…" : status.label}
    </span>
  );
}

export function SlotTray({
  ctx,
  job,
  counts,
  selectedSlotId,
  review,
  action,
  onSelect,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  counts: JobCounts;
  selectedSlotId: string;
  review: boolean;
  action?: ReactNode;
  onSelect: (slotId: string) => void;
}) {
  return (
    <section className="jobs-tray" aria-label="Slots">
      <header>
        <h3>Slots</h3>
        <span>
          {review
            ? "Select a Candidate to inspect or approve"
            : "Select a slot to see its details"}
        </span>
        <span className="jobs-tray-note">{trayNote(job, counts, review)}</span>
        {action}
      </header>
      <ol>
        {job.slots.map((slot) => {
          const candidate = slotCandidate(slot);
          const approval = candidate
            ? approvedCandidateLabel(
                candidate,
                ctx.approved,
                ctx.generationRecords
              )
            : null;
          return (
            <li key={slot.id}>
              <Button
                type="button"
                variant="ghost"
                className="jobs-tray-card"
                aria-pressed={slot.id === selectedSlotId}
                aria-label={
                  approval === null
                    ? `Slot ${slot.ordinal}`
                    : `Slot ${slot.ordinal} · ${approval}`
                }
                onClick={() => {
                  onSelect(slot.id);
                }}
              >
                <SlotThumb ctx={ctx} job={job} slot={slot} />
                <span className="jobs-tray-text">
                  <TrayTitle slot={slot} />
                  <TrayStatus
                    slot={slot}
                    paused={ctx.paused || job.paused}
                    stopping={job.cancelRequested}
                    approval={approval}
                    aside={
                      candidate !== undefined &&
                      ctx.setAside.has(candidate.resultId)
                    }
                  />
                </span>
              </Button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
