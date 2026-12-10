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
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useCallback, useId } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import type { ViewSettings } from "../../image-viewer/canvas/grid-canvas";
import {
  gridIsValid,
  initialGridSettings,
  manualGrid,
} from "../../image-viewer/store/grid-settings";
import {
  GridFitField,
  GridMeasurementFields,
} from "../../image-viewer/ui/grid-fields";
import { ImageViewer } from "../../image-viewer/ui/image-viewer";

export interface PreparedSelection {
  request: ApplyPixelGridInput;
  preview: GridPreview;
}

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
    input.imagePath === candidate.imagePath &&
    input.recordPath === candidate.recordPath &&
    input.width === candidate.width &&
    input.height === candidate.height &&
    input.hasAlpha === candidate.hasAlpha &&
    preview.settings.targetSize.width === request.targetSize.width &&
    preview.settings.targetSize.height === request.targetSize.height &&
    preview.settings.inputResultId === request.resultId &&
    preview.source.sourceId === candidate.sourceId &&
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
  active,
  selectable,
  sourceReady,
  onSelect,
  renderSelected,
}: {
  preview: GridPreview;
  active: boolean;
  selectable: boolean;
  sourceReady: boolean;
  onSelect: () => void;
  renderSelected?: () => ReactNode;
}) {
  const viewStatus = useCreateStore<{
    actual: Status;
    enlarged: Status;
  }>({
    actual: "loading",
    enlarged: "loading",
  });
  const ready = useSelector(
    viewStatus,
    ({ actual, enlarged }) => actual === "ready" && enlarged === "ready"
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
  const canSelect = ready && sourceReady && selectable;
  const isSelected = canSelect && active;
  const { settings } = preview;
  const target = settings.targetSize;
  const grid = settings.manualGrid ?? settings.detectedGrid;
  const longest = Math.max(target.width, target.height);
  const enlargedZoom = longest <= 16 ? 8 : 4;
  const zoom = longest > 32 ? 2 : enlargedZoom;
  return (
    <div className="space-y-3">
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
      {!preview.gridDetectionSkipped && settings.detectedGrid === null && (
        <output>
          Grid uncertain — review required.{" "}
          {settings.manualGrid === null
            ? "Area-sampled estimate."
            : "Manual grid applied."}
        </output>
      )}
      {grid !== null && (
        <p className="text-caption">
          {settings.manualGrid === null ? "Estimated" : "Manual"} grid: X{" "}
          {grid.pitchX}, Y {grid.pitchY} px; phase X {grid.phaseX}, Y{" "}
          {grid.phaseY}. Review required.
        </p>
      )}
      {settings.silhouetteCropped && (
        <p role="alert">Visible silhouette cropped — review required.</p>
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
        disabled={!canSelect}
        onClick={onSelect}
      >
        Select Candidate
      </Button>
      {isSelected && (
        <>
          <output>Selected for review</output>
          {renderSelected?.()}
        </>
      )}
    </div>
  );
}

function PreviewFailure({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const code = pixelGridErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return (
    <div className="space-y-2">
      <p role="alert">
        {code.success
          ? pixelGridErrors[code.data].message
          : "Target preview unavailable or Candidate identity changed."}
      </p>
      <Button type="button" variant="secondary" onClick={retry}>
        Retry local preview
      </Button>
    </div>
  );
}

function validMeasurement(
  manual: ApplyPixelGridInput["manualGrid"],
  source: GridPreview["source"]
) {
  return manual === null || gridIsValid(manual, source.width, source.height);
}

function matchesAdjustment(
  preview: GridPreview,
  initial: GridPreview,
  candidate: Candidate,
  submitted: ApplyPixelGridInput
) {
  return (
    matchesCandidate(preview, candidate, submitted) &&
    JSON.stringify(preview.source) === JSON.stringify(initial.source) &&
    JSON.stringify(preview.settings.palette) ===
      JSON.stringify(initial.settings.palette)
  );
}

function AdjustableComparison({
  editing,
  candidate,
  request,
  initial,
  active,
  onSelect,
  renderSelected,
}: {
  editing: Editing;
  candidate: Candidate;
  request: ApplyPixelGridInput;
  initial: GridPreview;
  active: boolean;
  onSelect: () => void;
  renderSelected?: (selection: PreparedSelection) => ReactNode;
}) {
  const gridStore = useCreateStore(
    initialGridSettings(
      initial.settings.detectedGrid,
      initial.settings.manualGrid
    )
  );
  const grid = useSelector(gridStore);
  const form = useForm({ defaultValues: { fit: request.fit } });
  const fit = useSelector(form.store, (state) => state.values.fit);
  const sourceStatus = useCreateStore<Status>("loading");
  const sourceReady = useSelector(sourceStatus) === "ready";
  const onSourceStatus = useCallback(
    (status: Status) => {
      sourceStatus.setState(() => status);
    },
    [sourceStatus]
  );
  // An explicit local preview request, not a generation or save. The mutation
  // owns both the submitted settings and their response; draft edits never
  // relabel a previous response.
  const adjustment = useMutation(
    editing.previewPixelGrid.mutationOptions({
      networkMode: "always",
      retry: false,
      gcTime: 0,
    })
  );
  const submitted = adjustment.variables ?? request;
  const current = adjustment.isIdle ? initial : adjustment.data;
  const manual = manualGrid(grid);
  const draft = applyPixelGridInputSchema.safeParse({
    ...request,
    manualGrid: manual,
    fit,
  });
  const { source } = initial;
  const valid = draft.success && validMeasurement(manual, source);

  const changed =
    !draft.success || JSON.stringify(draft.data) !== JSON.stringify(submitted);
  const matches =
    current !== undefined &&
    matchesAdjustment(current, initial, candidate, submitted);
  // Mutation data is absent during pending/error states.
  const ready = matches;
  return (
    <div className="space-y-3">
      <p className="text-caption font-mono break-all">
        Source {source.sourceId}
      </p>
      <ImageViewer
        width={source.width}
        height={source.height}
        src={initial.sourcePng}
        label="Original Source"
        canvasLabel="Original Source"
        identity={source.sourceId}
        gridStore={active ? gridStore : undefined}
        detectedGrid={initial.settings.detectedGrid}
        onStatusChange={onSourceStatus}
      />
      {active && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              valid &&
              draft.success &&
              sourceReady &&
              !adjustment.isPending
            ) {
              adjustment.mutate(draft.data);
            }
          }}
        >
          <GridMeasurementFields
            store={gridStore}
            width={source.width}
            height={source.height}
            disabled={adjustment.isPending}
          />
          <GridFitField
            value={fit}
            disabled={adjustment.isPending}
            onChange={(value) => {
              form.setFieldValue("fit", value);
            }}
          />
          {!valid && <p role="alert">Enter valid grid pitch and phase.</p>}
          {changed && <output>Grid changes not yet previewed.</output>}
          <Button
            type="submit"
            disabled={
              !valid || !sourceReady || adjustment.isPending || !changed
            }
          >
            Update local preview
          </Button>
        </form>
      )}
      {adjustment.isPending && <output>Preparing target preview…</output>}
      {!adjustment.isPending && !ready && (
        <PreviewFailure
          error={adjustment.error}
          retry={() => {
            adjustment.mutate(submitted);
          }}
        />
      )}
      {ready && current !== undefined && (
        <ComparisonViews
          key={JSON.stringify([
            current.source.sha256,
            current.targetSha256,
            current.settings,
          ])}
          preview={current}
          active={active}
          selectable={!active || !changed}
          sourceReady={sourceReady}
          onSelect={onSelect}
          renderSelected={(): ReactNode =>
            renderSelected?.({ request: submitted, preview: current })
          }
        />
      )}
    </div>
  );
}

function RequestedComparison({
  editing,
  candidate,
  request,
  active,
  onSelect,
  renderSelected,
}: {
  editing: Editing;
  candidate: Candidate;
  request: ApplyPixelGridInput;
  active: boolean;
  onSelect: () => void;
  renderSelected?: (selection: PreparedSelection) => ReactNode;
}) {
  // A reopened review must not join the previous mount’s in-flight request.
  const session = useId();
  const options = editing.previewPixelGrid.queryOptions({
    input: request,
    retry: false,
    networkMode: "always",
    refetchOnMount: "always",
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
  const preview = useQuery({
    ...options,
    queryKey: [...options.queryKey, session],
  });
  if (preview.isFetching || !preview.isFetchedAfterMount) {
    return <output>Preparing target preview…</output>;
  }
  if (
    !preview.isSuccess ||
    !matchesCandidate(preview.data, candidate, request)
  ) {
    return (
      <PreviewFailure
        error={preview.error}
        retry={() => {
          void preview.refetch();
        }}
      />
    );
  }
  return (
    <AdjustableComparison
      key={JSON.stringify([
        preview.data.inputCandidate,
        preview.data.source,
        preview.data.settings,
        preview.data.targetSha256,
      ])}
      editing={editing}
      candidate={candidate}
      request={request}
      initial={preview.data}
      active={active}
      onSelect={onSelect}
      renderSelected={renderSelected}
    />
  );
}

export function CandidateComparison({
  editing,
  candidate,
  request,
  selected,
  onSelect,
  context,
  renderSelected,
}: {
  editing: Editing;
  candidate: Candidate;
  request: ApplyPixelGridInput;
  selected: string | null;
  onSelect: (identity: string) => void;
  context?: string;
  renderSelected?: (selection: PreparedSelection) => ReactNode;
}) {
  const session = useId();
  // Active card identity is distinct from the exact prepared result, which
  // is only handed onward once the current response and views are ready.
  const identity = JSON.stringify([session, context, candidate, request]);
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
          key={identity}
          editing={editing}
          candidate={candidate}
          request={input.data}
          active={selected === identity}
          onSelect={() => {
            onSelect(identity);
          }}
          renderSelected={renderSelected}
        />
      ) : (
        <p role="alert">
          Target Size exceeds local pixel-grid preparation limits.
        </p>
      )}
    </section>
  );
}
