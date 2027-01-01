import type {
  Candidate,
  GenerationJob,
  GenerationSettings,
  GridPreview,
} from "@gameartcraft/contracts";
import { skipToken, useQuery } from "@tanstack/react-query";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import type { CSSProperties } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import {
  ActualSizes,
  fitScale,
  pixelZooms,
  ScaledImage,
  previewZoomLabel,
  usePreviewBox,
} from "../../../image-viewer/ui/preview-scale";
import type { PreviewZoom } from "../../../image-viewer/ui/preview-scale";
import { jobErrorMessage } from "../../../jobs/ui/job-queries";
import { pixelTarget } from "../../../jobs/ui/job-view-model";
import { usePreparedPreview } from "../../../jobs/ui/workspace/prepared-preview";
import type { PreparedPreviewContext } from "../../../jobs/ui/workspace/prepared-preview";
import { usePreviewFacts } from "../../../jobs/ui/workspace/preview-facts";
import { dimensions } from "./generation-settings-fields";

type Jobs = CoreQueryUtils["jobs"];
const hdZooms = [0.25, 0.5, 1] as const;

export const mattes = [
  { id: "checker", label: "Checkerboard" },
  { id: "dark", label: "Dark matte" },
  { id: "light", label: "Light matte" },
  { id: "green", label: "Green matte" },
];

export function useCandidateImage(
  jobs: Pick<Jobs, "preview">,
  projectId: string,
  jobId: string,
  candidate: Pick<Candidate, "resultId"> | undefined,
  original = false
) {
  return useQuery(
    jobs.preview.queryOptions({
      input:
        candidate === undefined
          ? skipToken
          : {
              projectId,
              jobId,
              resultId: candidate.resultId,
              ...(original ? { original } : {}),
            },
      networkMode: "always",
      retry: false,
      staleTime: Number.POSITIVE_INFINITY,
    })
  );
}

export interface View {
  slotId?: string;
  image: "source" | "prepared";
  zoom: PreviewZoom;
  grid: boolean;
  matte: string;
}

export function PreviewToolbar({
  view,
  update,
  hd,
  target,
  canInspect,
  canPrepare,
  fit,
}: {
  view: View;
  update: (value: Partial<View>) => void;
  hd: boolean;
  target: string;
  canInspect: boolean;
  canPrepare: boolean;
  fit?: number;
}) {
  const prepared = canPrepare && view.image === "prepared";
  const hdLabel = canPrepare ? "Target framing" : "Source size";
  return (
    <Toolbar aria-label="Candidate preview tools" className="composer-toolbar">
      <div className="composer-tool-segments">
        <ToolbarButton
          aria-pressed={!prepared}
          disabled={!canInspect}
          onClick={() => {
            update({ image: "source", zoom: "fit" });
          }}
        >
          Source
        </ToolbarButton>
        <ToolbarButton
          aria-pressed={prepared}
          disabled={!canPrepare}
          onClick={() => {
            update({ image: "prepared", zoom: "fit" });
          }}
        >
          {hd ? hdLabel : `Prepared ${target}`}
        </ToolbarButton>
      </div>
      <div className="composer-toolbar-spacer" />
      <div className="composer-tool-segments">
        {([...(hd ? hdZooms : pixelZooms), "fit"] as const).map((zoom) => (
          <ToolbarButton
            key={zoom}
            aria-pressed={view.zoom === zoom}
            disabled={!canInspect || (!hd && zoom !== "fit" && !prepared)}
            onClick={() => {
              update({ zoom });
            }}
          >
            {previewZoomLabel(zoom, fit, hd)}
          </ToolbarButton>
        ))}
      </div>
      {!hd && (
        <ToolbarButton
          className="composer-grid-toggle"
          aria-pressed={view.grid && prepared}
          disabled={!prepared}
          onClick={() => {
            update({ grid: !view.grid });
          }}
        >
          <span aria-hidden="true" /> Grid
        </ToolbarButton>
      )}
      <div className="composer-mattes">
        <span>Matte</span>
        {mattes.map(({ id, label }) => (
          <ToolbarButton
            key={id}
            className="composer-matte"
            data-matte={id}
            title={label}
            aria-label={label}
            aria-pressed={view.matte === id}
            disabled={!canInspect}
            onClick={() => {
              update({ matte: id });
            }}
          />
        ))}
      </div>
    </Toolbar>
  );
}

function PreviewStatus({
  sourceError,
  unavailable,
  prepared,
}: {
  sourceError: unknown;
  unavailable: boolean;
  prepared: boolean;
}) {
  const error = prepared
    ? "Prepared preview unavailable. Choose Source to inspect the saved image."
    : jobErrorMessage(sourceError, "Candidate preview unavailable.");
  return unavailable ? (
    <p role="alert">{error}</p>
  ) : (
    <output>
      {prepared ? "Preparing target preview…" : "Loading candidate…"}
    </output>
  );
}

interface PreviewGeometry extends CSSProperties {
  "--grid-columns": number;
  "--grid-rows": number;
}

function TargetFraming({
  width,
  height,
  target,
}: {
  width: number;
  height: number;
  target: NonNullable<GenerationSettings["targetSize"]>;
}) {
  const ratio = target.width / target.height;
  const frameWidth = Math.min(1, (height * ratio) / width);
  const frameHeight = Math.min(1, width / ratio / height);
  return (
    <div
      aria-hidden="true"
      className="composer-target-framing"
      style={{ width: `${frameWidth * 100}%`, height: `${frameHeight * 100}%` }}
    />
  );
}

function FailedSlotNotice({ job }: { job: GenerationJob }) {
  const failures = job.slots.filter(
    (slot) => slot.status === "failed" && slot.retryEligible
  );
  const slot = failures.at(0);
  if (failures.length !== 1 || !slot) {
    return null;
  }
  const ordinal = String(slot.ordinal).padStart(2, "0");
  return (
    <span className="composer-slot-failure">
      Slot {ordinal} failed. Retry sends only that slot.
    </span>
  );
}

function PreviewMetadata({
  facts,
  job,
  result,
  hd,
  target,
  savedWithLock,
  decision,
}: {
  facts: string;
  decision?: string;
  job: GenerationJob;
  result?: GridPreview;
  hd: boolean;
  savedWithLock: boolean;
  target: GenerationSettings["targetSize"];
}) {
  const palette = savedWithLock ? job.artDirection?.palette?.name : undefined;
  return (
    <div className="composer-stage-meta">
      <span>{facts}</span>
      {decision !== undefined && <span>{decision}</span>}
      {decision === undefined &&
        result &&
        result.settings.detectedGrid === null &&
        result.settings.manualGrid === null &&
        !result.gridDetectionSkipped && (
          <span>Grid uncertain · Review required</span>
        )}
      {palette !== undefined && (
        <span>
          {result
            ? `Palette Lock · ${palette}`
            : "Source · before Palette Lock"}
        </span>
      )}
      <FailedSlotNotice job={job} />
      {hd && target && <span>Prepare the delivery size in Jobs</span>}
    </div>
  );
}

function CandidateFrame({
  src,
  size,
  scale,
  dpr,
  hd,
  prepared,
  grid,
  framing,
}: {
  src: string;
  size: { width: number; height: number };
  scale: number;
  dpr: number;
  hd: boolean;
  prepared: boolean;
  grid: boolean;
  framing: GenerationSettings["targetSize"];
}) {
  const geometry: PreviewGeometry = {
    "--grid-columns": size.width,
    "--grid-rows": size.height,
  };
  return (
    <div className="composer-image-frame" style={geometry}>
      <ScaledImage
        src={src}
        alt={prepared ? "Prepared candidate" : "Source candidate"}
        size={size}
        scale={scale}
        dpr={dpr}
        hd={hd}
      />
      {grid && scale >= 1 && (
        <i aria-hidden="true" className="composer-pixel-grid" />
      )}
      {framing && (
        <TargetFraming
          width={size.width}
          height={size.height}
          target={framing}
        />
      )}
    </div>
  );
}

export function CandidateImage({
  candidate,
  job,
  jobs,
  previewContext,
  view,
  update,
  savedWithLock,
  ordinal,
  canPrepare,
  decision,
}: {
  /** What was decided about it, such as "Approved". */
  decision?: string;
  candidate: Candidate;
  job: GenerationJob;
  jobs: Jobs;
  previewContext: PreparedPreviewContext;
  view: View;
  update: (value: Partial<View>) => void;
  savedWithLock: boolean;
  ordinal: number;
  canPrepare: boolean;
}) {
  const { settings } = job.request;
  const hd = settings?.artType === "hd";
  const target = settings?.targetSize ?? null;
  const prepared = view.image === "prepared" && !hd && canPrepare;
  const source = useCandidateImage(
    jobs,
    previewContext.projectId,
    job.id,
    candidate,
    savedWithLock
  );
  const { preview, query } = usePreparedPreview(
    previewContext,
    candidate,
    pixelTarget(job),
    prepared
  );
  const src = prepared ? preview?.targetPng : source.data;
  const facts = usePreviewFacts(
    candidate,
    settings,
    prepared ? undefined : src,
    preview
  );
  const { attach, box, dpr } = usePreviewBox();
  const size = preview?.settings.targetSize ?? candidate;
  const fit = fitScale(box, size, dpr, hd);
  const scale = view.zoom === "fit" ? fit : view.zoom;
  const framing = hd && view.image === "prepared" ? target : null;
  const unavailable = prepared ? query.isError : source.isError;
  return (
    <>
      <PreviewToolbar
        view={view}
        update={update}
        hd={hd}
        target={dimensions(target)}
        canInspect
        canPrepare={canPrepare}
        fit={src === undefined ? undefined : fit}
      />
      <div className="composer-result">
        <span className="composer-canvas-label">
          {String(ordinal).padStart(2, "0")} · Inspecting
        </span>
        <div className="composer-preview-row">
          <div
            className="composer-image-canvas composer-scaled-viewport"
            ref={attach}
            data-matte={view.matte}
          >
            {src === undefined ? (
              <PreviewStatus
                sourceError={source.error}
                unavailable={unavailable}
                prepared={prepared}
              />
            ) : (
              <CandidateFrame
                src={src}
                size={size}
                scale={scale}
                dpr={dpr}
                hd={hd}
                prepared={prepared}
                grid={view.grid && preview !== undefined}
                framing={framing}
              />
            )}
          </div>
          {preview && (
            <ActualSizes
              src={preview.targetPng}
              size={size}
              className="composer-actual"
            />
          )}
        </div>
        <PreviewMetadata
          facts={facts}
          job={job}
          result={preview}
          hd={hd}
          target={target}
          savedWithLock={savedWithLock}
          decision={decision}
        />
      </div>
    </>
  );
}
