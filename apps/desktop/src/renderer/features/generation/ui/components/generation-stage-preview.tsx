import { targetSizeSchema } from "@gameartcraft/contracts";
import type {
  Candidate,
  GenerationJob,
  GenerationSettings,
  GridPreview,
} from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import type { CSSProperties } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { jobPreviewErrorMessage } from "../../../jobs/ui/job-queries";
import { aspectRatio, dimensions } from "./generation-settings-fields";

type Jobs = CoreQueryUtils["jobs"];
type Editing = Pick<CoreQueryUtils["editing"], "previewPixelGrid">;

const zooms = {
  pixel: [
    { id: "4", label: "4×" },
    { id: "8", label: "8×" },
    { id: "12", label: "12×" },
  ],
  hd: [
    { id: ".25", label: "25%" },
    { id: ".5", label: "50%" },
    { id: "1", label: "100%" },
  ],
};
export const mattes = [
  { id: "checker", label: "Checkerboard" },
  { id: "dark", label: "Dark matte" },
  { id: "light", label: "Light matte" },
  { id: "green", label: "Green matte" },
];

export function useCandidateImage(
  jobs: Jobs,
  projectId: string,
  jobId: string,
  candidate: Candidate,
  original = false
) {
  return useQuery(
    jobs.preview.queryOptions({
      input: {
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
  image: "original" | "prepared";
  zoom: string;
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
}: {
  view: View;
  update: (value: Partial<View>) => void;
  hd: boolean;
  target: string;
  canInspect: boolean;
  canPrepare: boolean;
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
            update({ image: "original", zoom: "fit" });
          }}
        >
          Original
        </ToolbarButton>
        <ToolbarButton
          aria-pressed={prepared}
          disabled={!canPrepare}
          onClick={() => {
            update({ image: "prepared", zoom: hd ? "fit" : "12" });
          }}
        >
          {hd ? hdLabel : `Prepared ${target}`}
        </ToolbarButton>
      </div>
      <div className="composer-toolbar-spacer" />
      <div className="composer-tool-segments">
        {[...zooms[hd ? "hd" : "pixel"], { id: "fit", label: "Fit" }].map(
          ({ id, label }) => (
            <ToolbarButton
              key={id}
              aria-pressed={view.zoom === id}
              disabled={!canInspect || (!hd && id !== "fit" && !prepared)}
              onClick={() => {
                update({ zoom: id });
              }}
            >
              {label}
            </ToolbarButton>
          )
        )}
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
  matte,
}: {
  sourceError: unknown;
  unavailable: boolean;
  prepared: boolean;
  matte: string;
}) {
  const error = prepared
    ? "Prepared preview unavailable. Choose Original to inspect the saved image."
    : jobPreviewErrorMessage(sourceError, "Candidate preview unavailable.");
  return (
    <div className="composer-image-canvas" data-matte={matte}>
      {unavailable ? (
        <p role="alert">{error}</p>
      ) : (
        <output>
          {prepared ? "Preparing target preview…" : "Loading candidate…"}
        </output>
      )}
    </div>
  );
}

interface PreviewGeometry extends CSSProperties {
  "--preview-width"?: string;
  "--preview-ratio": number;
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
      className="composer-target-framing"
      style={{ width: `${frameWidth * 100}%`, height: `${frameHeight * 100}%` }}
    >
      <span>
        {dimensions(target)} · {aspectRatio(target.width, target.height)}
      </span>
    </div>
  );
}

function ActualSize({
  src,
  width,
  height,
}: {
  src: string;
  width: number;
  height: number;
}) {
  return (
    <aside className="composer-actual">
      <span>Actual size</span>
      <div>
        {[1, 2].map((scale) => (
          <figure key={scale}>
            <img
              src={src}
              alt={`Prepared preview at ${scale}:1`}
              width={width * scale}
              height={height * scale}
            />
            <figcaption>{scale}×</figcaption>
          </figure>
        ))}
      </div>
    </aside>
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
  candidate,
  job,
  result,
  hd,
  target,
  palette,
}: {
  candidate: Candidate;
  job: GenerationJob;
  result?: GridPreview;
  hd: boolean;
  palette?: string;
  target: GenerationSettings["targetSize"];
}) {
  return (
    <div className="composer-stage-meta">
      <span>
        {hd && "Source "}
        {dimensions(candidate)}
        {result && ` → ${dimensions(result.settings.targetSize)}`}
        {" · "}Alpha{" "}
        {(result?.hasTransparency ?? candidate.hasAlpha) ? "yes" : "no"}
        {hd && ` · ${aspectRatio(candidate.width, candidate.height)}`}
        {hd &&
          target &&
          ` · Target ${dimensions(target)} (${aspectRatio(target.width, target.height)})`}
      </span>
      {result &&
        result.settings.detectedGrid === null &&
        !result.gridDetectionSkipped && (
          <span>Grid uncertain · Review required</span>
        )}
      {palette !== undefined && (
        <span>
          {result
            ? `Palette Lock · ${palette}`
            : "Original · before Palette Lock"}
        </span>
      )}
      <FailedSlotNotice job={job} />
      {hd && target && <span>Prepare the delivery size in Jobs</span>}
    </div>
  );
}

function PreviewImage({
  src,
  candidate,
  job,
  result,
  hd,
  target,
  view,
  palette,
}: {
  src: string;
  candidate: Candidate;
  job: GenerationJob;
  result?: GridPreview;
  hd: boolean;
  target: GenerationSettings["targetSize"];
  view: View;
  palette?: string;
}) {
  const preparedSize = result?.settings.targetSize;
  const width = preparedSize?.width ?? candidate.width;
  const height = preparedSize?.height ?? candidate.height;
  const zoom = view.zoom === "fit" ? undefined : Number(view.zoom);
  const naturalWidth = !hd && view.image === "original" ? "400px" : undefined;
  const geometry: PreviewGeometry = {
    "--preview-width": zoom === undefined ? naturalWidth : `${width * zoom}px`,
    "--preview-ratio": width / height,
    "--grid-columns": width,
    "--grid-rows": height,
  };
  return (
    <>
      <div className="composer-image-canvas" data-matte={view.matte}>
        <div className="composer-image-frame" data-hd={hd} style={geometry}>
          <img
            src={src}
            alt={result ? "Prepared candidate" : "Verified candidate"}
          />
          {view.grid && result && (
            <i aria-hidden="true" className="composer-pixel-grid" />
          )}
          {hd && target && view.image === "prepared" && (
            <TargetFraming width={width} height={height} target={target} />
          )}
        </div>
        {result && <ActualSize src={src} width={width} height={height} />}
      </div>
      <PreviewMetadata
        candidate={candidate}
        job={job}
        result={result}
        hd={hd}
        target={target}
        palette={palette}
      />
    </>
  );
}

function pixelPreviewTarget(settings: GenerationSettings | null) {
  return settings?.artType === "pixelArt"
    ? targetSizeSchema.safeParse(settings.targetSize).data
    : undefined;
}

export function CandidateImage({
  candidate,
  job,
  jobs,
  projectId,
  editing,
  view,
  savedWithLock,
}: {
  candidate: Candidate;
  job: GenerationJob;
  jobs: Jobs;
  projectId: string;
  editing: Editing;
  view: View;
  savedWithLock: boolean;
}) {
  const { settings } = job.request;
  const target = pixelPreviewTarget(settings);
  const original = useCandidateImage(
    jobs,
    projectId,
    job.id,
    candidate,
    savedWithLock
  );
  const prepared = useQuery(
    editing.previewPixelGrid.queryOptions({
      input: {
        projectId,
        resultId: candidate.resultId,
        targetSize: target ?? { width: 32, height: 32 },
        fit: "pad",
        manualGrid: null,
        paletteId: null,
        alphaThreshold: null,
      },
      enabled: target !== undefined && view.image === "prepared",
      networkMode: "always",
      retry: false,
      staleTime: Number.POSITIVE_INFINITY,
      gcTime: 0,
    })
  );
  const wantsPrepared = prepared.isEnabled;
  const matching =
    prepared.data?.inputCandidate.sha256 === candidate.sha256 &&
    prepared.data.inputCandidate.resultId === candidate.resultId;
  const result = matching && wantsPrepared ? prepared.data : undefined;
  const src = wantsPrepared ? result?.targetPng : original.data;
  const unavailable = wantsPrepared
    ? prepared.isError || (prepared.isSuccess && !matching)
    : original.isError;
  if (src === undefined) {
    return (
      <PreviewStatus
        sourceError={original.error}
        unavailable={unavailable}
        prepared={wantsPrepared}
        matte={view.matte}
      />
    );
  }
  return (
    <PreviewImage
      src={src}
      candidate={candidate}
      job={job}
      result={result}
      hd={settings?.artType === "hd"}
      target={settings?.targetSize ?? null}
      palette={savedWithLock ? job.artDirection?.palette?.name : undefined}
      view={view}
    />
  );
}
