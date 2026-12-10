import {
  applyPixelGridInputSchema,
  pixelGridErrorSchema,
  pixelGridErrors,
} from "@gameartcraft/contracts";
import type {
  ApplyPixelGridInput,
  Candidate,
  GridPreview,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useCallback } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import type { ViewSettings } from "../../image-viewer/canvas/grid-canvas";
import { ImageViewer } from "../../image-viewer/ui/image-viewer";

type Editing = Pick<CoreQueryUtils["editing"], "previewPixelGrid">;
type Status = ViewSettings["status"];

function matchesCandidate(
  preview: GridPreview,
  candidate: Candidate,
  request: ApplyPixelGridInput
) {
  const input = preview.inputCandidate;
  return (
    input.resultId === candidate.resultId &&
    input.sourceId === candidate.sourceId &&
    input.sha256 === candidate.sha256 &&
    input.width === candidate.width &&
    input.height === candidate.height &&
    input.hasAlpha === candidate.hasAlpha &&
    preview.settings.targetSize.width === request.targetSize.width &&
    preview.settings.targetSize.height === request.targetSize.height &&
    preview.settings.inputResultId === request.resultId &&
    preview.settings.fit === request.fit &&
    preview.settings.alphaThreshold === request.alphaThreshold &&
    (request.paletteId === null ||
      request.paletteId === preview.settings.palette?.id) &&
    JSON.stringify(preview.settings.manualGrid) ===
      JSON.stringify(request.manualGrid)
  );
}

function ComparisonViews({
  preview,
  selected,
  onSelect,
}: {
  preview: GridPreview;
  selected: string | null;
  onSelect: (identity: string) => void;
}) {
  const identity = [
    preview.inputCandidate.resultId,
    preview.inputCandidate.sha256,
    preview.source.sha256,
    preview.targetSha256,
    String(preview.gridDetectionSkipped),
    JSON.stringify(preview.settings),
  ].join(":");
  const viewStatus = useCreateStore<{
    source: Status;
    actual: Status;
    enlarged: Status;
  }>({
    source: "loading",
    actual: "loading",
    enlarged: "loading",
  });
  const ready = useSelector(
    viewStatus,
    ({ source, actual, enlarged }) =>
      source === "ready" && actual === "ready" && enlarged === "ready"
  );
  const sourceStatus = useCallback(
    (status: Status) => {
      viewStatus.setState((current) => ({ ...current, source: status }));
    },
    [viewStatus]
  );
  const actualStatus = useCallback(
    (status: Status) => {
      viewStatus.setState((current) => ({ ...current, actual: status }));
    },
    [viewStatus]
  );
  const enlargedStatus = useCallback(
    (status: Status) => {
      viewStatus.setState((current) => ({ ...current, enlarged: status }));
    },
    [viewStatus]
  );
  const isSelected = ready && selected === identity;
  const { source, settings } = preview;
  const target = settings.targetSize;
  const grid = settings.manualGrid ?? settings.detectedGrid;
  const longest = Math.max(target.width, target.height);
  const enlargedZoom = longest <= 16 ? 8 : 4;
  const zoom = longest > 32 ? 2 : enlargedZoom;
  return (
    <div className="space-y-3">
      <p className="text-caption font-mono break-all">
        Source {source.sourceId}
      </p>
      <ImageViewer
        width={source.width}
        height={source.height}
        src={preview.sourcePng}
        label="Original Source"
        canvasLabel="Original Source"
        identity={source.sourceId}
        onStatusChange={sourceStatus}
      />
      <p className="text-caption">
        Target Size {target.width} × {target.height} px · Prepared preview (not
        saved)
      </p>
      <ImageViewer
        width={target.width}
        height={target.height}
        src={preview.targetPng}
        label="Prepared preview · 1:1"
        canvasLabel="Prepared preview at 1:1"
        identity={preview.inputCandidate.resultId}
        initialZoom={1}
        fixedZoom
        onStatusChange={actualStatus}
      />
      <ImageViewer
        width={target.width}
        height={target.height}
        src={preview.targetPng}
        label={`Prepared preview · ${zoom}× nearest`}
        canvasLabel="Enlarged prepared preview"
        identity={preview.inputCandidate.resultId}
        initialZoom={zoom}
        fixedZoom
        onStatusChange={enlargedStatus}
      />
      {preview.gridDetectionSkipped && (
        <p className="text-caption">
          No grid correction selected — area-sampled target.
        </p>
      )}
      {!preview.gridDetectionSkipped && grid === null && (
        <output>
          Grid uncertain — review required. Area-sampled estimate.
        </output>
      )}
      {grid !== null && (
        <p className="text-caption">
          Estimated grid: X {grid.pitchX}, Y {grid.pitchY} px; phase X{" "}
          {grid.phaseX}, Y {grid.phaseY}. Review required.
        </p>
      )}
      <p className="text-caption">
        {settings.palette
          ? `Palette Lock verified: ${settings.palette.name}`
          : "No palette constraint"}{" "}
        · {preview.hasTransparency ? "Transparency present" : "Opaque result"} ·{" "}
        {settings.fit === "pad" ? "Transparent pad" : "Crop"}
      </p>
      <Button
        type="button"
        variant="secondary"
        aria-pressed={isSelected}
        disabled={!ready}
        onClick={() => {
          onSelect(identity);
        }}
      >
        Select Candidate
      </Button>
      {isSelected && <output>Selected for review</output>}
    </div>
  );
}

function RequestedComparison({
  editing,
  candidate,
  request,
  selected,
  onSelect,
}: {
  editing: Editing;
  candidate: Candidate;
  request: ApplyPixelGridInput;
  selected: string | null;
  onSelect: (identity: string) => void;
}) {
  const preview = useQuery(
    editing.previewPixelGrid.queryOptions({
      input: request,
      retry: false,
      networkMode: "always",
      refetchOnMount: "always",
      staleTime: Number.POSITIVE_INFINITY,
      gcTime: 0,
    })
  );
  if (preview.isFetching || !preview.isFetchedAfterMount) {
    return <output>Preparing target preview…</output>;
  }
  if (
    !preview.isSuccess ||
    !matchesCandidate(preview.data, candidate, request)
  ) {
    const code = pixelGridErrorSchema.safeParse(
      preview.error instanceof ORPCError ? preview.error.code : undefined
    );
    return (
      <div className="space-y-2">
        <p role="alert">
          {code.success
            ? pixelGridErrors[code.data].message
            : "Target preview unavailable or Candidate identity changed."}
        </p>
        <Button
          variant="secondary"
          onClick={() => {
            void preview.refetch();
          }}
        >
          Retry local preview
        </Button>
      </div>
    );
  }
  return (
    <ComparisonViews
      key={`${preview.data.source.sha256}:${preview.data.targetSha256}`}
      preview={preview.data}
      selected={selected}
      onSelect={onSelect}
    />
  );
}

export function CandidateComparison({
  editing,
  candidate,
  request,
  selected,
  onSelect,
}: {
  editing: Editing;
  candidate: Candidate;
  request: ApplyPixelGridInput;
  selected: string | null;
  onSelect: (identity: string) => void;
}) {
  const input = applyPixelGridInputSchema.safeParse(request);
  return (
    <section
      aria-label={`Candidate review — ${candidate.resultId}`}
      className="border-workbench-divider min-w-0 space-y-2 border-t pt-3"
    >
      <p className="text-caption font-mono break-all">
        Candidate {candidate.resultId}
      </p>
      {input.success ? (
        <RequestedComparison
          editing={editing}
          candidate={candidate}
          request={input.data}
          selected={selected}
          onSelect={onSelect}
        />
      ) : (
        <p role="alert">
          Target Size exceeds local pixel-grid preparation limits.
        </p>
      )}
    </section>
  );
}
