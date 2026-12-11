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
import { hashKey, useMutation, useQuery } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useId } from "react";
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
    hashKey([preview.settings.manualGrid]) === hashKey([request.manualGrid])
  );
}

function DetectionNotice({
  preview,
  active,
}: {
  preview: GridPreview;
  active: boolean;
}) {
  const { settings } = preview;
  if (preview.gridDetectionSkipped) {
    return (
      <p className="text-caption">
        No grid correction selected — area-sampled target.
      </p>
    );
  }
  if (settings.detectedGrid !== null) {
    return null;
  }
  if (settings.manualGrid !== null) {
    return (
      <output>Grid uncertain — review required. Manual grid applied.</output>
    );
  }
  return (
    <output>
      Grid uncertain — review required. Area-sampled estimate.
      {!active && " Select Candidate to set a manual grid."}
    </output>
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
  const { settings } = preview;
  const target = settings.targetSize;
  const grid = settings.manualGrid ?? settings.detectedGrid;
  const longest = Math.max(target.width, target.height);
  const enlargedZoom = longest <= 16 ? 8 : 4;
  const zoom = longest > 32 ? 2 : enlargedZoom;
  const actualView = useCreateStore<ViewSettings>({
    zoom: 1,
    status: "loading",
  });
  const enlargedView = useCreateStore<ViewSettings>({
    zoom,
    status: "loading",
  });
  const actualReady = useSelector(
    actualView,
    (state) => state.status === "ready"
  );
  const enlargedReady = useSelector(
    enlargedView,
    (state) => state.status === "ready"
  );
  const canSelect = actualReady && enlargedReady && sourceReady && selectable;
  const isSelected = canSelect && active;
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
        viewStore={actualView}
        fixedZoom
      />
      <ImageViewer
        width={target.width}
        height={target.height}
        src={preview.targetPng}
        label={`Prepared preview · ${zoom}× nearest`}
        canvasLabel="Enlarged prepared preview"
        identity={preview.inputCandidate.resultId}
        viewStore={enlargedView}
        fixedZoom
      />
      <DetectionNotice preview={preview} active={active} />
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
    hashKey([preview.source, preview.preparationInput]) ===
      hashKey([initial.source, initial.preparationInput]) &&
    hashKey([preview.settings.palette]) === hashKey([initial.settings.palette])
  );
}

function sourceLabel(preview: GridPreview) {
  return preview.preparationInput === undefined
    ? "Original Source"
    : "Background-prepared input";
}
function comparisonInput(preview: GridPreview) {
  return {
    ...(preview.preparationInput ?? preview.source),
    identity: preview.preparationInput?.resultId ?? preview.source.sourceId,
  };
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
  const sourceView = useCreateStore<ViewSettings>({
    zoom: "fit",
    status: "loading",
  });
  const sourceReady = useSelector(
    sourceView,
    (state) => state.status === "ready"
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
  const source = comparisonInput(initial);
  const parseDraft = (
    fit: ApplyPixelGridInput["fit"],
    manual: ApplyPixelGridInput["manualGrid"]
  ) =>
    applyPixelGridInputSchema.safeParse({
      ...request,
      manualGrid: manual,
      fit,
    });
  const validateFit = ({
    value,
  }: {
    value: { fit: ApplyPixelGridInput["fit"] };
  }) => (parseDraft(value.fit, null).success ? undefined : "Enter valid fit.");
  const form = useForm({
    defaultValues: { fit: request.fit },
    validators: { onMount: validateFit, onChange: validateFit },
    onSubmit: ({ value }) => {
      const manual = manualGrid(gridStore.get());
      const parsed = parseDraft(value.fit, manual);
      if (
        parsed.success &&
        validMeasurement(manual, source) &&
        sourceView.get().status === "ready" &&
        !adjustment.isPending
      ) {
        adjustment.mutate(parsed.data);
      }
    },
  });
  const fit = useSelector(form.store, (state) => state.values.fit);
  const canSubmit = useSelector(form.store, (state) => state.canSubmit);
  const manual = manualGrid(grid);
  const draft = parseDraft(fit, manual);
  const valid = canSubmit && draft.success && validMeasurement(manual, source);

  const changed =
    !draft.success || hashKey([draft.data]) !== hashKey([submitted]);
  const ready =
    current !== undefined &&
    matchesAdjustment(current, initial, candidate, submitted);
  return (
    <div className="space-y-3">
      <p className="text-caption font-mono break-all">
        Source {source.sourceId}
      </p>
      <ImageViewer
        width={source.width}
        height={source.height}
        src={initial.inputPng}
        label={sourceLabel(initial)}
        canvasLabel={sourceLabel(initial)}
        identity={source.identity}
        gridStore={active ? gridStore : undefined}
        detectedGrid={initial.settings.detectedGrid}
        viewStore={sourceView}
      />
      {active && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (valid && sourceReady && !adjustment.isPending && changed) {
              void form.handleSubmit();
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
          key={hashKey([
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
      key={hashKey([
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
  const identity = hashKey([session, context, candidate, request]);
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
