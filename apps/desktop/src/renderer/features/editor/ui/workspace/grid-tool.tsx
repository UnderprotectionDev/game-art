import {
  applyPixelGridInputSchema,
  pixelGridErrorSchema,
  pixelGridErrors,
} from "@gameartcraft/contracts";
import type {
  ApplyPixelGridInput,
  Palette,
  PixelGridInspection,
} from "@gameartcraft/contracts";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { Toggle } from "@gameartcraft/ui/components/toggle";
import { ToggleGroup } from "@gameartcraft/ui/components/toggle-group";
import { ORPCError } from "@orpc/client";
import {
  keepPreviousData,
  skipToken,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/react-store";
import { useId, useLayoutEffect, useMemo } from "react";

import {
  estimateSquareGrid,
  gridIsValid,
  initialGridSettings,
  manualGrid,
  numericValue,
} from "../../../image-viewer/store/grid-settings";
import type { GridSettings } from "../../../image-viewer/store/grid-settings";
import { sameSize as sameImageSize } from "../../../image-viewer/ui/hd-delivery-summary";
import type { TargetDraft } from "../../store/editor-store";
import { useEditorSave, useEditorCurrent } from "./editor-current";
import { dims, shortId, useEditorEnv } from "./editor-env";
import type { GridStart } from "./editor-env";
import { EditorFrame } from "./editor-frame";
import type { StagePane, StageStatus } from "./editor-frame";
import {
  ActionButton,
  Hint,
  InspectorActions,
  InspectorPanel,
  InspectorSection,
  Notice,
  Segmented,
  WellField,
} from "./inspector-kit";
import type { Tone } from "./inspector-kit";
import { PitchIcon } from "./tool-icons";
import { useToolSettings } from "./tool-settings";
import { useSettledPreviewInput } from "./use-settled-preview-input";

type Fit = ApplyPixelGridInput["fit"];
type TargetPreset = TargetDraft["preset"];

const presets: readonly (readonly [TargetPreset, string])[] = [
  ["16", "16"],
  ["32", "32"],
  ["64", "64"],
  ["128", "128"],
  ["custom", "W×H"],
];

function initialTarget(
  target: { width: number; height: number } | undefined,
  start: GridStart | undefined
): TargetDraft {
  const width = start?.targetSize.width ?? target?.width ?? 32;
  const height = start?.targetSize.height ?? target?.height ?? 32;
  const preset = presets.find(
    ([id]) => id !== "custom" && Number(id) === width && width === height
  );
  return {
    sampling: start?.sampling,
    preset: preset?.[0] ?? "custom",
    width: String(width),
    height: String(height),
    fit: start?.fit ?? "pad",
    paletteId: start?.paletteId ?? "",
    guideRevisionId: start?.guideRevisionId ?? "",
  };
}

function gridMessage(error: unknown, fallback: string) {
  const code = pixelGridErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? pixelGridErrors[code.data].message : fallback;
}

function format(value: number) {
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

function signed(value: string) {
  const number = numericValue(value);
  if (Number.isNaN(number) || number <= 0) {
    return value;
  }
  return `+${value}`;
}

/** Grid steps re-prepare the result they started from: a saved grid result
 * is not a grid input itself. */
function useGridBase() {
  const { input } = useEditorEnv();
  const { result, steps } = useEditorCurrent();
  if (steps.at(-1)?.tool !== "grid") {
    return result;
  }
  return steps.findLast((step) => step.tool !== "grid")?.result ?? input;
}

/** The reviewed Jobs selection, else the recipe the input was prepared
 * with, e.g. a Revision's previous grid correction. */
function gridStart(
  inspection: PixelGridInspection,
  start: GridStart | undefined
): GridStart | undefined {
  const recipe = inspection.startingSettings;
  return (
    start ??
    (recipe === undefined
      ? undefined
      : {
          sampling:
            recipe.manualGrid === null &&
            recipe.detectedGrid === null &&
            !recipe.guide
              ? "area"
              : undefined,
          targetSize: recipe.targetSize,
          manualGrid: recipe.manualGrid,
          fit: recipe.fit,
          // No new palette: the input keeps its inherited lock.
          paletteId: null,
          guideRevisionId: recipe.guide?.revision.revisionId,
        })
  );
}

function gridRequest(
  projectId: string,
  resultId: string,
  inspection: PixelGridInspection,
  settings: GridSettings,
  draft: TargetDraft
) {
  const input = inspection.preparationInput ?? inspection.source;
  const manual = draft.sampling === "area" ? null : manualGrid(settings);
  const parsed = applyPixelGridInputSchema.safeParse({
    projectId,
    resultId,
    targetSize: {
      width: numericValue(draft.width),
      height: numericValue(draft.height),
    },
    manualGrid: manual,
    sampling: draft.sampling,
    fit: draft.fit,
    paletteId: draft.paletteId === "" ? null : draft.paletteId,
    alphaThreshold: null,
    guideRevisionId:
      draft.sampling === "area"
        ? undefined
        : draft.guideRevisionId || undefined,
  });
  const valid =
    parsed.success &&
    (manual === null || gridIsValid(manual, input.width, input.height));
  return valid ? parsed.data : undefined;
}

interface GridPreviewInput {
  request: ApplyPixelGridInput;
  palette: Palette | null;
}

function useGridPreview(input: GridPreviewInput | undefined) {
  const {
    editing: { previewPixelGrid },
  } = useEditorEnv();
  const request = input?.request;
  const options = previewPixelGrid.queryOptions({
    input: request ?? skipToken,
    retry: false,
    networkMode: "always",
  });
  return useQuery({
    ...options,
    queryKey: [...options.queryKey, input?.palette],
    // Native decoding cannot be aborted. Keep its fetch status until it settles.
    queryFn:
      request === undefined
        ? skipToken
        : async () => await previewPixelGrid.call(request),
    placeholderData: keepPreviousData,
  });
}

function FramingCard({
  fit,
  title,
  detail,
  request,
}: {
  fit: Fit;
  title: string;
  detail: string;
  request: GridPreviewInput | undefined;
}) {
  const preview = useGridPreview(
    request === undefined
      ? undefined
      : { ...request, request: { ...request.request, fit } }
  );
  return (
    <Toggle value={fit} className="editor-framing-card" aria-label={title}>
      <span className="editor-framing-thumb transparency-checker">
        {preview.data !== undefined && (
          <img src={preview.data.targetPng} alt="" />
        )}
      </span>
      <b>{title}</b>
      <small>{detail}</small>
    </Toggle>
  );
}

function pitchText(value: number) {
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

function pitchInvalid(value: string) {
  return !(numericValue(value) >= 1);
}

function startingGrid(
  inspection: PixelGridInspection,
  target: { width: number; height: number } | undefined,
  start: GridStart | undefined
): GridSettings {
  const input = inspection.preparationInput ?? inspection.source;
  const settings = initialGridSettings(
    inspection.detectedGrid ??
      estimateSquareGrid(input, target ?? { width: 32, height: 32 }),
    start?.manualGrid
  );
  return {
    ...settings,
    pitchX: pitchText(Number(settings.pitchX)),
    pitchY: pitchText(Number(settings.pitchY)),
  };
}

function sameDimensions(a: Size, b: Size) {
  return a.width === b.width && a.height === b.height;
}

function aspectDiffers(
  input: { width: number; height: number },
  target: { width: number; height: number }
) {
  return (
    Math.abs(input.width / input.height - target.width / target.height) > 0.01
  );
}

type GridPreview = ReturnType<typeof useGridPreview>;
type GridSource = PixelGridInspection["source"];
type DetectedGrid = PixelGridInspection["detectedGrid"];

interface Size {
  width: number;
  height: number;
}

function gridBadge(
  manual: boolean,
  detected: DetectedGrid
): {
  badge: string;
  tone: Tone;
} {
  if (manual) {
    return { badge: "manual", tone: "data" };
  }
  if (detected === null) {
    return { badge: "uncertain", tone: "warning" };
  }
  return { badge: "detected", tone: "success" };
}

function previewMessage(
  request: ApplyPixelGridInput | undefined,
  error: unknown
) {
  if (request === undefined) {
    return "Enter a valid target, pitch and phase.";
  }
  if (error !== null) {
    return gridMessage(error, "Grid preview unavailable.");
  }
  return "Preparing preview…";
}

function gridAfterPane({
  preview,
  previewError,
  request,
  targetSize,
  targetValid,
  savedId,
}: {
  preview: GridPreview;
  previewError: unknown;
  request: ApplyPixelGridInput | undefined;
  targetSize: Size;
  targetValid: boolean;
  savedId?: string;
}): StagePane {
  const { data } = preview;
  if (data === undefined) {
    return {
      role: "After",
      caption: ["Preview", targetValid ? dims(targetSize) : "—"],
      message: previewMessage(request, previewError),
      alert: request === undefined || previewError !== null,
    };
  }
  return {
    role: "After",
    caption: [
      savedId === undefined ? "Preview" : shortId("C", savedId),
      dims(data.settings.targetSize),
    ],
    tail: [savedId === undefined ? "not applied" : "saved"],
    canvasLabel: "Grid correction preview",
    src: data.targetPng,
    width: data.settings.targetSize.width,
    height: data.settings.targetSize.height,
    identity: data.targetSha256,
    pixelGrid: true,
  };
}

function gridTail(manual: boolean, detected: DetectedGrid) {
  if (manual) {
    return "manual grid";
  }
  return detected === null ? "grid uncertain" : "grid detected";
}

function gridBeforePane({
  inspection,
  sourceId,
  input,
  png,
  overlay,
  manual,
}: {
  inspection: PixelGridInspection;
  sourceId: string;
  input: GridSource;
  png: string;
  overlay?: { store: Store<GridSettings>; detectedGrid: DetectedGrid };
  manual: boolean;
}): StagePane {
  const { detectedGrid: detected, preparationInput } = inspection;
  return {
    role: "Before",
    caption: [
      preparationInput === undefined
        ? shortId("SRC", sourceId)
        : shortId("C", preparationInput.resultId),
      dims(input),
    ],
    tail: [overlay ? gridTail(manual, detected) : "Area sampling"],
    canvasLabel: "Source grid overlay",
    src: png,
    width: input.width,
    height: input.height,
    identity: `${input.sha256}-grid`,
    smooth: Math.max(input.width, input.height) > 256,
    overlay,
  };
}

function gridStartOf(request: ApplyPixelGridInput): GridStart {
  return {
    sampling: request.sampling,
    targetSize: request.targetSize,
    manualGrid: request.manualGrid,
    fit: request.fit,
    paletteId: request.paletteId,
    guideRevisionId: request.guideRevisionId,
  };
}

/** The newest editor step when it is a grid step: the tool remounts on the
 * saved result and starts from the settings that step was saved with. */
function useAppliedGrid() {
  const { steps } = useEditorCurrent();
  const last = steps.at(-1);
  return last?.tool === "grid" ? last : undefined;
}

function startOf(
  applied: { grid?: GridStart } | undefined,
  inspection: PixelGridInspection,
  start: GridStart | undefined
) {
  return applied?.grid ?? gridStart(inspection, start);
}

/** The last Grid step is saved only while its settings and pixels still match. */
function savedGridId({
  applied,
  request,
  targetSha256,
  pending,
}: {
  applied: ReturnType<typeof useAppliedGrid>;
  request: ApplyPixelGridInput | undefined;
  targetSha256: string | undefined;
  pending: boolean;
}) {
  const same =
    !pending &&
    applied?.grid !== undefined &&
    applied.result.sha256 === targetSha256 &&
    request !== undefined &&
    JSON.stringify(gridStartOf(request)) === JSON.stringify(applied.grid);
  return same ? applied.result.resultId : undefined;
}

function gridDetail(savedId: string | undefined, hasPreview: boolean) {
  if (savedId !== undefined) {
    return `No draft · ${shortId("C", savedId)} is saved`;
  }
  return hasPreview ? "Preview · not applied" : "Preview pending";
}

function gridStatus({
  request,
  uncertain,
  crop,
  hasPreview,
  pitchX,
  targetSize,
  targetValid,
  savedId,
}: {
  request: ApplyPixelGridInput | undefined;
  uncertain: boolean;
  crop: boolean;
  hasPreview: boolean;
  pitchX: string;
  targetSize: Size;
  targetValid: boolean;
  savedId?: string;
}): StageStatus {
  if (request === undefined) {
    return {
      tone: "danger",
      title: "Grid settings invalid",
      detail: "Last valid preview retained",
    };
  }
  if (uncertain) {
    return {
      tone: "warning",
      title: "Grid uncertain · review pitch",
      detail: "Estimate the pitch or drag the overlay",
    };
  }
  if (crop) {
    return {
      tone: "warning",
      title: "Crop cuts visible pixels",
      detail: "Pad keeps the full silhouette",
    };
  }
  return {
    tone: "success",
    title: `${request.sampling === "area" ? "Area sampling" : `Grid ${format(numericValue(pitchX))} px`} · ${targetValid ? dims(targetSize) : "—"}`,
    detail: gridDetail(savedId, hasPreview),
  };
}

function TargetSection({
  draft,
  targetValid,
  disabled,
  onTarget,
}: {
  draft: TargetDraft;
  targetValid: boolean;
  disabled: boolean;
  onTarget: (patch: Partial<TargetDraft>) => void;
}) {
  return (
    <InspectorSection label="TARGET" rule="none">
      <Segmented
        label="Target size"
        value={draft.preset}
        options={presets}
        disabled={disabled}
        onChange={(preset) => {
          onTarget(
            preset === "custom"
              ? { preset }
              : { preset, width: preset, height: preset }
          );
        }}
      />
      {draft.preset === "custom" && (
        <div className="editor-well-row">
          <WellField
            label="Target width"
            prefix="W"
            inputMode="numeric"
            value={draft.width}
            invalid={!targetValid}
            onChange={(width) => {
              onTarget({ width });
            }}
          />
          <WellField
            label="Target height"
            prefix="H"
            inputMode="numeric"
            value={draft.height}
            invalid={!targetValid}
            onChange={(height) => {
              onTarget({ height });
            }}
          />
        </div>
      )}
    </InspectorSection>
  );
}

function FramingSection({
  fit,
  request,
  onTarget,
}: {
  fit: Fit;
  request: GridPreviewInput | undefined;
  onTarget: (patch: Partial<TargetDraft>) => void;
}) {
  return (
    <InspectorSection label="FRAMING">
      <ToggleGroup
        aria-label="Framing"
        className="editor-framing"
        value={[fit]}
        onValueChange={(next: unknown[]) => {
          const [chosen] = next;
          if (chosen === "pad" || chosen === "crop") {
            onTarget({ fit: chosen });
          }
        }}
      >
        <FramingCard
          fit="pad"
          title="Pad"
          detail="Keep full silhouette"
          request={request}
        />
        <FramingCard
          fit="crop"
          title="Crop"
          detail="Center crop to the target"
          request={request}
        />
      </ToggleGroup>
    </InspectorSection>
  );
}

function PitchHint({
  uncertain,
  manual,
}: {
  uncertain: boolean;
  manual: boolean;
}) {
  if (uncertain) {
    return (
      <Hint tone="warning">
        Estimated from the target size. Enter the pitch to use a manual grid.
      </Hint>
    );
  }
  if (manual) {
    return <Hint>Manual grid · drag the overlay on Before to move phase.</Hint>;
  }
  return (
    <Hint>
      Grid aligns with source edges. Review the result before approval.
    </Hint>
  );
}

function PitchSection({
  settings,
  uncertain,
  manualReset,
  onEdit,
}: {
  settings: GridSettings;
  uncertain: boolean;
  manualReset: boolean;
  onEdit: (patch: Partial<GridSettings>) => void;
}) {
  const { manual } = settings;
  return (
    <InspectorSection
      label="PITCH · SOURCE PX"
      aside={manual ? "manual" : undefined}
      asideTone="data"
    >
      <div className="editor-well-row">
        <WellField
          label="Grid pitch X"
          prefix={
            <>
              <PitchIcon /> X
            </>
          }
          value={settings.pitchX}
          invalid={uncertain || pitchInvalid(settings.pitchX)}
          onChange={(pitchX) => {
            onEdit({ pitchX });
          }}
        />
        <WellField
          label="Grid pitch Y"
          prefix={
            <>
              <PitchIcon /> Y
            </>
          }
          value={settings.pitchY}
          invalid={pitchInvalid(settings.pitchY)}
          onChange={(pitchY) => {
            onEdit({ pitchY });
          }}
        />
      </div>
      {manualReset ? (
        <Hint tone="warning">
          Manual grid reset because the input dimensions changed.
        </Hint>
      ) : (
        <PitchHint uncertain={uncertain} manual={manual} />
      )}
      <div className="editor-section-head">
        <h3>PHASE</h3>
      </div>
      <div className="editor-well-row">
        <WellField
          label="Grid phase X"
          prefix="X"
          value={manual ? settings.phaseX : signed(settings.phaseX)}
          onChange={(phaseX) => {
            onEdit({ phaseX: phaseX.replace("+", "") });
          }}
        />
        <WellField
          label="Grid phase Y"
          prefix="Y"
          value={manual ? settings.phaseY : signed(settings.phaseY)}
          onChange={(phaseY) => {
            onEdit({ phaseY: phaseY.replace("+", "") });
          }}
        />
      </div>
    </InspectorSection>
  );
}

function useGridPalette(paletteId: string) {
  const { projectId, styles } = useEditorEnv();
  const query = useQuery(
    styles.listPalettes.queryOptions({
      input: { projectId },
      retry: false,
      networkMode: "always",
    })
  );
  const entries = query.data?.palettes ?? [];
  const selected = entries.find(({ id }) => id === paletteId) ?? null;
  return {
    selected,
    entries,
    pending: query.isPending,
    readFailed: query.isError,
    valid:
      paletteId === "" ||
      (query.isSuccess && !query.isFetching && selected !== null),
  };
}

function PaletteSection({
  value,
  inherited,
  disabled,
  onChange,
  palettes,
  pending,
  readFailed,
}: {
  value: string;
  inherited: string | undefined;
  disabled: boolean;
  onChange: (paletteId: string) => void;
  palettes: Palette[];
  pending: boolean;
  readFailed: boolean;
}) {
  const id = useId();
  const missingOption =
    value !== "" && !palettes.some((palette) => palette.id === value);
  return (
    <InspectorSection>
      <div className="editor-inline-field">
        <label htmlFor={id}>
          <span aria-hidden="true">PALETTE</span>
          <span className="sr-only">Grid palette</span>
        </label>
        <NativeSelect
          id={id}
          className="editor-palette-select"
          value={value}
          disabled={disabled}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        >
          <NativeSelectOption value="">
            {inherited === undefined
              ? "No palette constraint"
              : `Keep ${inherited} lock`}
          </NativeSelectOption>
          {missingOption && (
            <NativeSelectOption value={value}>
              {pending ? "Reading selected palette…" : "Unavailable palette"}
            </NativeSelectOption>
          )}
          {palettes.map((palette) => (
            <NativeSelectOption key={palette.id} value={palette.id}>
              {palette.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {readFailed && (
        <Notice tone="danger" title="Palettes unavailable" role="alert">
          Could not read saved palettes.
        </Notice>
      )}
      {missingOption && !pending && (
        <Notice tone="danger" title="Selected Palette unavailable" role="alert">
          Choose another palette or clear the selection before applying Grid.
        </Notice>
      )}
    </InspectorSection>
  );
}

function samplingDescription(settings: {
  manualGrid: unknown;
  detectedGrid: unknown;
}) {
  return settings.manualGrid === null && settings.detectedGrid === null
    ? "Alpha-weighted area sampling."
    : "Each target pixel uses a grid cell.";
}

function ValidationNotice({
  request,
  preview,
  previewError,
  pending,
  crop,
  framing,
}: {
  request: ApplyPixelGridInput | undefined;
  preview: GridPreview;
  previewError: unknown;
  pending: boolean;
  crop: boolean;
  framing: boolean;
}) {
  const { data } = preview;
  if (request === undefined) {
    return (
      <Notice tone="danger" title="Settings invalid" role="alert">
        {gridMessage(
          undefined,
          "Enter valid target dimensions, grid pitch and phase."
        )}
      </Notice>
    );
  }
  if (previewError !== null) {
    return (
      <Notice tone="danger" title="Preview unavailable" role="alert">
        {gridMessage(previewError, "Could not preview the grid.")}
      </Notice>
    );
  }
  if (pending || data === undefined) {
    return <Notice tone="muted" title="Preparing preview" />;
  }
  if (crop) {
    return (
      <Notice tone="warning" title="Crop boundary shown">
        Crop cuts visible pixels. Pad keeps the full silhouette.
      </Notice>
    );
  }
  return (
    <Notice
      tone="success"
      title={`${dims(data.settings.targetSize)} · matches target`}
    >
      {data.settings.fit === "pad" && framing
        ? "Transparent padding keeps the aspect ratio."
        : samplingDescription(data.settings)}
    </Notice>
  );
}

function applyLabel({
  pending,
  framing,
  manual,
  fit,
  pitchX,
}: {
  pending: boolean;
  framing: boolean;
  manual: boolean;
  fit: Fit;
  pitchX: string;
}) {
  if (pending) {
    return "Applying…";
  }
  if (framing) {
    return `Apply ${fit}`;
  }
  return manual ? `Apply ${format(numericValue(pitchX))}` : "Apply grid";
}

function inspectorHeader(
  framing: boolean,
  targetValid: boolean,
  targetSize: Size,
  detection: { badge: string; tone: Tone }
): { title: string; badge: string | undefined; tone: Tone } {
  if (!framing) {
    return {
      title: "Pixel grid",
      badge: detection.badge,
      tone: detection.tone,
    };
  }
  return {
    title: "Grid framing",
    badge: targetValid ? dims(targetSize) : undefined,
    tone: "muted",
  };
}

function GridGuideSection({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (revisionId: string) => void;
  disabled: boolean;
}) {
  const id = useId();
  const { catalog, projectId } = useEditorEnv();
  const revisions = useQuery(
    catalog.list.queryOptions({
      input: { projectId },
      retry: false,
      networkMode: "always",
    })
  );
  const entries = [
    ...(revisions.data?.approved ?? []),
    ...(revisions.data?.previous ?? []),
  ];
  if (entries.length === 0 && value === "") {
    return null;
  }
  return (
    <InspectorSection>
      <label htmlFor={id}>Logical grid guide</label>
      <NativeSelect
        id={id}
        value={value}
        disabled={disabled || !revisions.isSuccess}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      >
        <NativeSelectOption value="">Automatic detection</NativeSelectOption>
        {entries.map((entry) => (
          <NativeSelectOption
            key={entry.approvedRevision.revisionId}
            value={entry.approvedRevision.revisionId}
          >
            {entry.assetName ?? "Approved Revision"} ·{" "}
            {shortId("R", entry.approvedRevision.revisionId)} ·{" "}
            {dims(entry.revisionResult)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </InspectorSection>
  );
}

function useGridOverlay(
  grid: Store<GridSettings>,
  detected: PixelGridInspection["detectedGrid"]
) {
  const pitchX = detected?.pitchX;
  const pitchY = detected?.pitchY;
  const phaseX = detected?.phaseX;
  const phaseY = detected?.phaseY;
  // Keep the canvas controller attached when a new preview measures the same grid.
  return useMemo(
    () => ({
      store: grid,
      detectedGrid:
        pitchX === undefined ||
        pitchY === undefined ||
        phaseX === undefined ||
        phaseY === undefined
          ? null
          : { pitchX, pitchY, phaseX, phaseY },
    }),
    [grid, pitchX, pitchY, phaseX, phaseY]
  );
}

function detectionForPreview(
  draft: TargetDraft,
  preview: ReturnType<typeof useGridPreview>,
  inspection: PixelGridInspection
) {
  return draft.guideRevisionId !== "" &&
    preview.isSuccess &&
    !preview.isPlaceholderData
    ? preview.data.settings.detectedGrid
    : inspection.detectedGrid;
}
function gridPresentation(
  area: boolean,
  settings: GridSettings,
  detected: DetectedGrid,
  framing: boolean,
  targetValid: boolean,
  targetSize: Size
) {
  return {
    uncertain: !area && detected === null && !settings.manual,
    header: inspectorHeader(
      framing,
      targetValid,
      targetSize,
      area
        ? { badge: "Area", tone: "success" }
        : gridBadge(settings.manual, detected)
    ),
    dockHint:
      area || pitchInvalid(settings.pitchX)
        ? undefined
        : format(numericValue(settings.pitchX)),
  };
}

function useGridMeasurement(
  inspection: PixelGridInspection,
  resultId: string,
  start: GridStart | undefined,
  applied: boolean
) {
  const env = useEditorEnv();
  const { store } = env;
  const input = inspection.preparationInput ?? inspection.source;
  const previous = store.get().gridMeasurement;
  const previousSettings = previous?.grid.get();
  const sameSize = previous !== undefined && sameDimensions(previous, input);
  const keepManual = sameSize && previousSettings?.manual === true;
  const dropJobsGrid =
    !applied &&
    Boolean(env.gridStart?.manualGrid) &&
    resultId !== env.input.resultId &&
    !sameDimensions(input, env.input);
  const defaults = startingGrid(
    inspection,
    env.target,
    dropJobsGrid ? gridStart(inspection, undefined) : start
  );
  const grid = useCreateStore(keepManual ? previousSettings : defaults);
  const settings = useSelector(grid);
  const outstandingReset =
    previous?.resetBaseline !== undefined &&
    previousSettings === previous.resetBaseline;
  const manualReset =
    !applied &&
    (outstandingReset ||
      (!sameSize && (dropJobsGrid || previousSettings?.manual === true)));
  const measurement = useCreateStore({
    width: input.width,
    height: input.height,
    grid,
    // Editing, dragging or resetting replaces this snapshot.
    resetBaseline: manualReset ? settings : undefined,
  }).get();

  // Canvas drags write directly to this store, so retain the store itself.
  useLayoutEffect(() => {
    store.setState((state) => ({
      ...state,
      gridMeasurement: measurement,
    }));
  }, [store, measurement]);

  return {
    grid,
    settings,
    defaults,
    manualReset: settings === measurement.resetBaseline,
  };
}

/** Keep stays off until the image has its Target Size; the way there is here. */
function KeepHint() {
  const { hd, input, target, identity } = useEditorEnv();
  const { result } = useEditorCurrent();
  const waiting =
    !hd &&
    identity.kind !== "revision" &&
    target !== undefined &&
    !sameImageSize(input, target) &&
    sameImageSize(result, input);
  return waiting ? <Hint>Apply the grid to turn on Keep.</Hint> : null;
}

function GridEditor({
  inspection,
  png,
}: {
  inspection: PixelGridInspection;
  png: string;
}) {
  const env = useEditorEnv();
  const result = useGridBase();
  const queries = useQueryClient();
  const applied = useAppliedGrid();
  const start = useMemo(
    () => startOf(applied, inspection, env.gridStart),
    [applied, inspection, env.gridStart]
  );
  const { resultId } = result;
  const { grid, settings, defaults, manualReset } = useGridMeasurement(
    inspection,
    resultId,
    start,
    applied !== undefined
  );
  const [keptTarget, setKeptTarget] = useToolSettings("grid");
  const draft = useMemo(
    () => keptTarget ?? initialTarget(env.target, start),
    [keptTarget, env.target, start]
  );
  const { projectId } = env;
  const palette = useGridPalette(draft.paletteId);
  const request = useMemo(
    () => gridRequest(projectId, resultId, inspection, settings, draft),
    [projectId, resultId, inspection, settings, draft]
  );
  const previewInput = useMemo(
    () =>
      request === undefined
        ? undefined
        : { request, palette: palette.selected },
    [request, palette.selected]
  );
  const previewKey = env.editing.previewPixelGrid.key({ type: "query" });
  const settled = useSettledPreviewInput(previewInput, previewKey);
  const preview = useGridPreview(settled);
  const apply = useEditorSave(
    env.editing.applyPixelGrid.mutationOptions({
      networkMode: "always",
      onError: (error) => {
        if (error instanceof ORPCError && error.code === "STALE_PREVIEW") {
          void queries.invalidateQueries({
            queryKey: env.styles.listPalettes.key({ type: "query" }),
          });
          void queries.invalidateQueries({ queryKey: previewKey });
        }
      },
    }),
    (saved, variables) => ({
      tool: "grid",
      label: `grid ${dims(saved.candidate)}`,
      result: saved.candidate,
      grid: gridStartOf(variables.grid),
    })
  );
  const input = inspection.preparationInput ?? inspection.source;
  const area = draft.sampling === "area";
  const detected = detectionForPreview(draft, preview, inspection);
  const overlay = useGridOverlay(grid, detected);
  const targetSize = {
    width: numericValue(draft.width),
    height: numericValue(draft.height),
  };
  const targetValid =
    Number.isInteger(targetSize.width) && Number.isInteger(targetSize.height);
  const framing = targetValid && aspectDiffers(input, targetSize);
  const edit = (patch: Partial<GridSettings>) => {
    apply.reset();
    grid.setState((state) => ({ ...state, ...patch, manual: true }));
  };
  const setTarget = (patch: Partial<TargetDraft>) => {
    apply.reset();
    setKeptTarget({ ...draft, ...patch });
  };
  const { manual } = settings;
  const { uncertain, header, dockHint } = gridPresentation(
    area,
    settings,
    detected,
    framing,
    targetValid,
    targetSize
  );
  const { data } = preview;
  const crop = data?.settings.silhouetteCropped === true;
  const previewError = previewInput === settled ? preview.error : null;
  const pending = previewInput !== settled || preview.isFetching;
  const canApply = [
    palette.valid,
    request !== undefined,
    preview.isSuccess,
    !preview.isPlaceholderData,
    !pending,
    !apply.saving,
  ].every(Boolean);
  const savedId = savedGridId({
    applied,
    request,
    targetSha256: data?.targetSha256,
    pending,
  });
  return (
    <EditorFrame
      tool="grid"
      status={gridStatus({
        request,
        uncertain,
        crop,
        hasPreview: data !== undefined,
        pitchX: settings.pitchX,
        targetSize,
        targetValid,
        savedId,
      })}
      before={gridBeforePane({
        inspection,
        sourceId: result.sourceId,
        input,
        png,
        overlay: draft.sampling === "area" ? undefined : overlay,
        manual,
      })}
      after={gridAfterPane({
        preview,
        previewError,
        request,
        targetSize,
        targetValid,
        savedId,
      })}
      dockHint={dockHint}
      inspector={
        <InspectorPanel
          title={header.title}
          badge={header.badge}
          badgeTone={header.tone}
        >
          <TargetSection
            draft={draft}
            targetValid={targetValid}
            disabled={apply.saving}
            onTarget={setTarget}
          />
          {framing && (
            <FramingSection
              fit={draft.fit}
              request={settled}
              onTarget={setTarget}
            />
          )}
          <InspectorSection label="SAMPLING">
            <Segmented
              label="Grid sampling"
              value={draft.sampling ?? "auto"}
              options={[
                ["auto", "Auto"],
                ["area", "Area sampling"],
              ]}
              disabled={apply.saving}
              onChange={(sampling) => {
                setTarget({ sampling });
              }}
            />
            <Hint>
              {draft.sampling === "area"
                ? "Blends covered pixels from the original input. Fine edges can become partially transparent."
                : "Auto samples grid centers when the grid is reliable and uses area sampling when it is uncertain."}
            </Hint>
          </InspectorSection>
          {draft.sampling !== "area" && (
            <>
              <PitchSection
                settings={settings}
                uncertain={uncertain}
                manualReset={manualReset}
                onEdit={edit}
              />
              <GridGuideSection
                value={draft.guideRevisionId}
                disabled={apply.saving}
                onChange={(guideRevisionId) => {
                  setTarget({ guideRevisionId });
                }}
              />
            </>
          )}
          <PaletteSection
            value={draft.paletteId}
            inherited={inspection.inheritedPalette?.name}
            palettes={palette.entries}
            pending={palette.pending}
            readFailed={palette.readFailed}
            disabled={apply.saving}
            onChange={(paletteId) => {
              setTarget({ paletteId });
            }}
          />
          <InspectorSection label={framing ? "RESULT" : "VALIDATION"}>
            <ValidationNotice
              request={request}
              preview={preview}
              previewError={previewError}
              pending={pending}
              crop={crop}
              framing={framing}
            />
            {apply.isError && (
              <Notice tone="danger" title="Not applied" role="alert">
                {gridMessage(apply.error, "Could not prepare the grid.")}
              </Notice>
            )}
          </InspectorSection>
          <InspectorActions>
            <KeepHint />
            <ActionButton
              variant="secondary"
              disabled={apply.saving}
              onClick={() => {
                apply.reset();
                grid.setState(() => ({ ...defaults }));
                setKeptTarget(undefined);
              }}
            >
              Reset
            </ActionButton>
            <ActionButton
              disabled={!canApply}
              onClick={() => {
                if (request !== undefined && data !== undefined && canApply) {
                  apply.mutate({
                    grid: request,
                    expectedPalette: data.settings.palette,
                  });
                }
              }}
            >
              {applyLabel({
                pending: apply.isPending,
                framing,
                manual,
                fit: draft.fit,
                pitchX: settings.pitchX,
              })}
            </ActionButton>
          </InspectorActions>
        </InspectorPanel>
      }
    />
  );
}

function inspectingMessage(
  inspection: { isError: boolean; error: unknown },
  png: { isError: boolean }
) {
  if (inspection.isError) {
    return gridMessage(inspection.error, "Could not inspect the Source grid.");
  }
  return png.isError
    ? "Source preview unavailable."
    : "Inspecting Source grid…";
}

export function GridTool() {
  const env = useEditorEnv();
  const result = useGridBase();
  const input = { projectId: env.projectId, resultId: result.resultId };
  const inspection = useQuery(
    env.editing.inspectPixelGrid.queryOptions({
      input,
      retry: false,
      networkMode: "always",
    })
  );
  const png = useQuery(
    env.editing.gridInputPreview.queryOptions({
      input,
      retry: false,
      networkMode: "always",
    })
  );
  if (inspection.isSuccess && png.isSuccess) {
    return <GridEditor inspection={inspection.data} png={png.data} />;
  }
  const failed = inspection.isError || png.isError;
  const message = inspectingMessage(inspection, png);
  return (
    <EditorFrame
      tool="grid"
      status={{
        tone: failed ? "danger" : "muted",
        title: failed ? "Grid unavailable" : "Inspecting grid",
        detail: failed ? message : "Reading the Source",
      }}
      after={{
        role: "After",
        caption: [dims(result)],
        message,
        alert: failed,
      }}
      inspector={
        <InspectorPanel title="Pixel grid">
          <InspectorSection rule="none">
            {failed ? (
              <>
                <Notice tone="danger" title="Grid unavailable" role="alert">
                  {message}
                </Notice>
                <InspectorActions>
                  <ActionButton
                    variant="secondary"
                    onClick={() => {
                      void inspection.refetch();
                      void png.refetch();
                    }}
                  >
                    Retry grid detection
                  </ActionButton>
                </InspectorActions>
              </>
            ) : (
              <Hint>Inspecting Source grid…</Hint>
            )}
          </InspectorSection>
        </InspectorPanel>
      }
    />
  );
}
