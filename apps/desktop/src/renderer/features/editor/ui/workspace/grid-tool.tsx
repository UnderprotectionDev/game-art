import {
  applyPixelGridInputSchema,
  pixelGridErrorSchema,
  pixelGridErrors,
} from "@gameartcraft/contracts";
import type {
  ApplyPixelGridInput,
  Candidate,
  Palette,
  PixelGridInspection,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { Switch } from "@gameartcraft/ui/components/switch";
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
import type { ReactNode } from "react";

import {
  defaultTargetSize,
  editGridSettings,
  gridCellCount,
  gridIsValid,
  initialGridSettings,
  manualGrid,
  numericValue,
  sourcePixelsPerSpritePixel,
} from "../../../image-viewer/store/grid-settings";
import type { GridSettings } from "../../../image-viewer/store/grid-settings";
import { visibleSize } from "../../canvas/pixel-stats";
import {
  editorHistory,
  maxTargetEdge,
  showResult,
  targetDraft,
  targetPresets,
} from "../../store/editor-store";
import type { EditorStep, TargetDraft } from "../../store/editor-store";
import { isDamaged } from "./damaged-image";
import { useReportUnapplied } from "./draft-guard";
import {
  didSave,
  useEditorSave,
  useEditorCurrent,
  usePixelStats,
  useResultImage,
  useSamePixels,
} from "./editor-current";
import { dims, shortId, useEditorEnv, useResultLabel } from "./editor-env";
import type { EditorEnv, GridStart, PendingChange } from "./editor-env";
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
  ...targetPresets.map((edge) => [edge, edge] as const),
  ["custom", "W×H"],
];

/** The size chosen for this image before, else its Target Size. */
function initialTarget(
  target: Size | undefined,
  input: Size,
  start: GridStart | undefined
): TargetDraft {
  const chosen =
    target !== undefined &&
    Math.max(target.width, target.height) <= maxTargetEdge
      ? target
      : defaultTargetSize(input);
  return targetDraft(start?.targetSize ?? chosen, {
    sampling: start?.sampling,
    colors: start?.colors,
    trim: start?.trim,
    fit: start?.fit ?? "pad",
    paletteId: start?.paletteId ?? "",
    guideRevisionId: start?.guideRevisionId ?? "",
  });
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

function gridInput(inspection: PixelGridInspection) {
  return inspection.preparationInput ?? inspection.source;
}

/** The settings an earlier Grid correction of this image was saved with. */
function recipeStart(inspection: PixelGridInspection): GridStart | undefined {
  const recipe = inspection.startingSettings;
  if (recipe === undefined) {
    return undefined;
  }
  return {
    // Without a grid in the image both choices give the same pixels.
    sampling:
      recipe.manualGrid === null &&
      recipe.detectedGrid === null &&
      inspection.detectedGrid !== null &&
      !recipe.guide
        ? "area"
        : undefined,
    colors: recipe.colors,
    trim: recipe.trim,
    targetSize: recipe.targetSize,
    manualGrid: recipe.manualGrid,
    fit: recipe.fit,
    // A lock the input already carries is inherited, not chosen again.
    paletteId:
      recipe.palette === null ||
      recipe.palette.id === inspection.inheritedPalette?.id
        ? null
        : recipe.palette.id,
    guideRevisionId: recipe.guide?.revision.revisionId,
  };
}

/** Grid and Scale results are prepared again from the image below them, so
 * the last Grid step under the current result still describes it. */
function sessionStart(steps: readonly EditorStep[]): GridStart | undefined {
  const saved = steps.findLast((step) => step.tool === "grid");
  if (saved?.grid === undefined) {
    return undefined;
  }
  // Any other later edit is a new input: only the size choice carries over.
  const later = steps.slice(steps.indexOf(saved) + 1);
  return later.every((step) => step.tool === "scale")
    ? saved.grid
    : { ...saved.grid, manualGrid: null, paletteId: null };
}

function gridRequest(
  projectId: string,
  resultId: string,
  inspection: PixelGridInspection,
  settings: GridSettings,
  draft: TargetDraft
) {
  const input = gridInput(inspection);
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
    // A palette already decides the colors.
    colors:
      draft.paletteId === "" && inspection.inheritedPalette === null
        ? draft.colors
        : undefined,
    trim: draft.trim === true ? true : undefined,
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

function pitchText(value: string) {
  return value === "" ? "" : format(Number(value));
}

function pitchInvalid(value: string) {
  return !(numericValue(value) >= 1);
}

function gridFields(
  detected: DetectedGrid,
  manual: ApplyPixelGridInput["manualGrid"] = null
): GridSettings {
  const settings = initialGridSettings(detected, manual);
  return {
    ...settings,
    pitchX: pitchText(settings.pitchX),
    pitchY: pitchText(settings.pitchY),
  };
}

/** Whether two field sets describe the same grid. */
function sameGrid(a: GridSettings, b: GridSettings) {
  return JSON.stringify(manualGrid(a)) === JSON.stringify(manualGrid(b));
}

function targetKey(draft: TargetDraft) {
  return JSON.stringify([
    numericValue(draft.width),
    numericValue(draft.height),
    draft.sampling ?? "auto",
    draft.colors ?? "auto",
    draft.trim === true,
    draft.fit,
    draft.paletteId,
    draft.guideRevisionId,
  ]);
}

function isTargetEdge(value: number) {
  return Number.isInteger(value) && value >= 1 && value <= maxTargetEdge;
}

function sameDimensions(a: Size, b: Size) {
  return a.width === b.width && a.height === b.height;
}

/** The cells of a grid that do not match the target. */
function otherCells(
  grid: ApplyPixelGridInput["manualGrid"],
  input: Size,
  target: Size | undefined
) {
  const cells =
    grid !== null && gridIsValid(grid, input.width, input.height)
      ? gridCellCount(input, grid)
      : undefined;
  return cells !== undefined &&
    target !== undefined &&
    !sameDimensions(cells, target)
    ? cells
    : undefined;
}

function isSpriteSize(size: Size) {
  return isTargetEdge(size.width) && isTargetEdge(size.height);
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
    return { badge: "automatic", tone: "muted" };
  }
  return { badge: "detected", tone: "success" };
}

function previewMessage(
  request: ApplyPixelGridInput | undefined,
  error: unknown
) {
  if (request === undefined) {
    return "Fix the marked settings to see a preview.";
  }
  if (error !== null) {
    return gridMessage(error, "Grid preview unavailable.");
  }
  return "Preparing preview…";
}

function afterTail(targetValid: boolean, savedLabel: string | undefined) {
  if (!targetValid) {
    return "last valid size";
  }
  return savedLabel === undefined ? "not applied" : "saved";
}

function gridAfterPane({
  preview,
  previewError,
  request,
  targetSize,
  targetValid,
  savedLabel,
}: {
  preview: GridPreview;
  previewError: unknown;
  request: ApplyPixelGridInput | undefined;
  targetSize: Size;
  targetValid: boolean;
  savedLabel?: string;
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
    caption: [savedLabel ?? "Preview", dims(data.settings.targetSize)],
    tail: [afterTail(targetValid, savedLabel)],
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
  return detected === null ? "no grid found" : "grid detected";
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

/** Names a step by what differs between two grids of the same size. */
function gridLabel(size: Size, grid: ApplyPixelGridInput) {
  const colors =
    grid.colors === "all" ? "blended" : grid.colors && `${grid.colors} colors`;
  return [
    `Grid ${dims(size)}`,
    grid.manualGrid && `pitch ${format(grid.manualGrid.pitchX)}`,
    colors,
    grid.trim === true && "filled",
  ]
    .filter(Boolean)
    .join(" · ");
}

function gridStartOf(request: ApplyPixelGridInput): GridStart {
  return {
    sampling: request.sampling,
    colors: request.colors,
    trim: request.trim,
    targetSize: request.targetSize,
    manualGrid: request.manualGrid,
    fit: request.fit,
    paletteId: request.paletteId,
    guideRevisionId: request.guideRevisionId,
  };
}

/** Saved images Keep can return to: this session's results, the ones the
 * current result was made from, then others made from the same Source. */
function useSavedResults(current: Candidate) {
  const { catalog, projectId, identity, input, store } = useEditorEnv();
  const steps = useSelector(store, (state) => state.steps);
  const undone = useSelector(store, (state) => state.undone);
  const record = useQuery(
    catalog.record.queryOptions({
      input: { projectId, resultId: current.resultId },
      retry: false,
      networkMode: "always",
    })
  );
  const gallery = useQuery(
    catalog.list.queryOptions({
      input: { projectId },
      retry: false,
      networkMode: "always",
    })
  );
  return useMemo(() => {
    const session = editorHistory({ steps, undone }).map((step) => step.result);
    // A correction cannot continue from an image older than its Revision.
    const earlier =
      identity.kind === "revision"
        ? []
        : (record.data?.steps ?? [])
            // A raw image is never the prepared sprite, only its input.
            .filter((step) => step.local?.operation === "pixelGrid")
            .map((step) => step.result);
    const others =
      identity.kind === "revision"
        ? []
        : (gallery.data?.candidates ?? [])
            .filter(
              ({ origin, result }) =>
                origin === "local" && result.sourceId === current.sourceId
            )
            .map(({ result }) => result);
    return [current, input, ...session, ...earlier, ...others];
  }, [current, gallery.data, identity.kind, input, record.data, steps, undone]);
}

interface GridProblem {
  title: string;
  detail: string;
}

/** Which pitches a grid on this image can have. */
function pitchRule({ width, height }: Size) {
  const most =
    width === height ? `${width}` : `${width} for X and ${height} for Y`;
  return `Pitch goes from 1 to ${most} in steps of 0.25. Phase is smaller than the pitch.`;
}

function settingsProblem(targetValid: boolean, input: Size): GridProblem {
  return targetValid
    ? { title: "Check the grid", detail: pitchRule(input) }
    : {
        title: "Check the size",
        detail: `Use whole numbers from 1–${maxTargetEdge} px.`,
      };
}

function gridStatus({
  problem,
  applying,
  crop,
  pending,
  fields,
  area,
  targetSize,
  savedLabel,
}: {
  problem: GridProblem | undefined;
  applying: boolean;
  crop: boolean;
  pending: boolean;
  fields: GridSettings;
  area: boolean;
  targetSize: Size;
  savedLabel?: string;
}): StageStatus {
  if (problem !== undefined) {
    return { tone: "danger", ...problem };
  }
  const size = dims(targetSize);
  if (applying) {
    return {
      tone: "data",
      title: `Applying ${size}…`,
      detail: "Saving the PNG",
    };
  }
  if (savedLabel !== undefined) {
    return {
      tone: "success",
      title: `${size} · saved`,
      detail: `${savedLabel} has these pixels`,
    };
  }
  let title = `Grid ${format(numericValue(fields.pitchX))} px · ${size}`;
  if (area) {
    title = `Area sampling · ${size}`;
  } else if (pitchInvalid(fields.pitchX)) {
    title = `Sprite · ${size}`;
  }
  if (crop) {
    return { tone: "warning", title, detail: "Crop cuts visible pixels" };
  }
  return {
    tone: "data",
    title,
    detail: pending ? "Preparing the preview…" : "Preview · not applied",
  };
}

function TargetSection({
  draft,
  targetValid,
  disabled,
  onTarget,
  children,
}: {
  draft: TargetDraft;
  targetValid: boolean;
  disabled: boolean;
  onTarget: (patch: Partial<TargetDraft>) => void;
  children: ReactNode;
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
            invalid={!isTargetEdge(numericValue(draft.width))}
            onChange={(width) => {
              onTarget({ width });
            }}
          />
          <WellField
            label="Target height"
            prefix="H"
            inputMode="numeric"
            value={draft.height}
            invalid={!isTargetEdge(numericValue(draft.height))}
            onChange={(height) => {
              onTarget({ height });
            }}
          />
        </div>
      )}
      {!targetValid && (
        <Hint tone="danger">Use whole numbers from 1–{maxTargetEdge} px.</Hint>
      )}
      {children}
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
  manual,
  detected,
  input,
  target,
}: {
  manual: ApplyPixelGridInput["manualGrid"];
  detected: DetectedGrid;
  input: Size;
  target: { size: Size; fit: Fit } | undefined;
}) {
  if (manual !== null) {
    if (!gridIsValid(manual, input.width, input.height)) {
      return <Hint tone="danger">{pitchRule(input)}</Hint>;
    }
    const cells = gridCellCount(input, manual);
    if (!isSpriteSize(cells)) {
      return (
        <Hint tone="warning">
          This pitch makes {dims(cells)} cells. A sprite is at most{" "}
          {maxTargetEdge}×{maxTargetEdge}, so use a larger pitch.
        </Hint>
      );
    }
    // Target compares the cells with the chosen size.
    return <Hint>Drag the grid on Before to move its phase.</Hint>;
  }
  if (detected !== null) {
    return <Hint>This grid was found in the image itself.</Hint>;
  }
  const ratio =
    target === undefined
      ? undefined
      : sourcePixelsPerSpritePixel(input, target.size, target.fit);
  return (
    <Hint>
      {ratio !== undefined &&
        `≈${ratio.toLocaleString("en-US", { maximumFractionDigits: 1 })} source px per sprite pixel. `}
      Enter a pitch only if you know the image’s own grid.
    </Hint>
  );
}

/** The sprite size the image's own cells make, when it is not the target. */
function CellSuggestion({
  cells,
  target,
  disabled,
  onUse,
}: {
  cells: Size;
  target: Size;
  disabled: boolean;
  onUse: () => void;
}) {
  if (!isSpriteSize(cells)) {
    // Too many cells for a sprite, so there is no size to offer.
    return null;
  }
  return (
    <div className="editor-grid-mismatch">
      <Hint tone="warning">
        The grid makes {dims(cells)} sprite pixels. {dims(target)} would resize
        them.
      </Hint>
      <ActionButton variant="secondary" disabled={disabled} onClick={onUse}>
        Use {dims(cells)}
      </ActionButton>
    </div>
  );
}

function PitchSection({
  fields,
  manualReset,
  disabled,
  onEdit,
  onAutomatic,
  children,
}: {
  fields: GridSettings;
  manualReset: boolean;
  disabled: boolean;
  onEdit: (patch: Partial<GridSettings>) => void;
  onAutomatic: () => void;
  children: ReactNode;
}) {
  const { manual } = fields;
  const phaseDisabled =
    disabled || pitchInvalid(fields.pitchX) || pitchInvalid(fields.pitchY);
  return (
    <InspectorSection
      label="PITCH · SOURCE PX"
      aside={
        manual ? (
          <Button
            variant="ghost"
            className="editor-section-action"
            disabled={disabled}
            onClick={onAutomatic}
          >
            Back to automatic
          </Button>
        ) : undefined
      }
    >
      <div className="editor-well-row">
        <WellField
          label="Grid pitch X"
          prefix={
            <>
              <PitchIcon /> X
            </>
          }
          placeholder="Auto"
          value={fields.pitchX}
          disabled={disabled}
          invalid={manual && pitchInvalid(fields.pitchX)}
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
          placeholder="Auto"
          value={fields.pitchY}
          disabled={disabled}
          invalid={manual && pitchInvalid(fields.pitchY)}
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
        children
      )}
      <div className="editor-section-head">
        <h3>PHASE</h3>
      </div>
      <div className="editor-well-row">
        <WellField
          label="Grid phase X"
          prefix="X"
          placeholder="Auto"
          value={manual ? fields.phaseX : signed(fields.phaseX)}
          disabled={phaseDisabled}
          onChange={(phaseX) => {
            onEdit({ phaseX: phaseX.replace("+", "") });
          }}
        />
        <WellField
          label="Grid phase Y"
          prefix="Y"
          placeholder="Auto"
          value={manual ? fields.phaseY : signed(fields.phaseY)}
          disabled={phaseDisabled}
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

const samplingDescriptions = {
  grid: "Each sprite pixel uses one grid cell.",
  merged: "The image’s grid has another size, so its cells are resized.",
  area: "Each sprite pixel blends the area it covers.",
  palette: "Each sprite pixel uses one of the image’s own colors.",
};

const colorChoices = [16, 24, 32, 48] as const;

/** Colors only shape a result prepared without a pixel grid. */
function ColorsSection({
  value,
  blended,
  disabled,
  onChange,
}: {
  value: TargetDraft["colors"];
  /** The shown result had too few pixels to pick whole colors from. */
  blended: boolean;
  disabled: boolean;
  onChange: (colors: TargetDraft["colors"]) => void;
}) {
  const id = useId();
  let hint =
    "Uses the image’s own colors, so outlines stay solid. Fewer colors look flatter.";
  if (value === "all") {
    hint =
      "Mixes neighboring colors. Softer, and small sprites can look blurry.";
  } else if (blended) {
    hint =
      "The image has too few pixels at this size, so neighboring colors mix.";
  }
  return (
    <InspectorSection>
      <div className="editor-inline-field">
        <label htmlFor={id}>
          <span aria-hidden="true">COLORS</span>
          <span className="sr-only">Sprite colors</span>
        </label>
        <NativeSelect
          id={id}
          className="editor-palette-select"
          value={String(value ?? "auto")}
          disabled={disabled}
          onChange={(event) => {
            const choice = event.target.value;
            onChange(
              choice === "all"
                ? choice
                : colorChoices.find((count) => String(count) === choice)
            );
          }}
        >
          <NativeSelectOption value="auto">Automatic</NativeSelectOption>
          {colorChoices.map((count) => (
            <NativeSelectOption key={count} value={String(count)}>
              Up to {count}
            </NativeSelectOption>
          ))}
          <NativeSelectOption value="all">All, blended</NativeSelectOption>
        </NativeSelect>
      </div>
      <Hint>{hint}</Hint>
    </InspectorSection>
  );
}

/** Art that covers less than this share of the frame loses detail to it. */
const wellFilled = 0.88;

/** From this many source pixels per sprite pixel, thin parts disappear. */
const detailLost = 16;

function losesDetail({ width, height }: Size, ratio: number) {
  return Math.max(width, height) <= 32 && ratio >= detailLost;
}

/** Source pixels per sprite pixel that still leave detail to gain. */
const detailedSource = 2;

function FillFrame({
  preview,
  detailed,
  checked,
  unchanged,
  disabled,
  onChange,
}: {
  preview: string | undefined;
  /** The Source has pixels to spare for larger art. */
  detailed: boolean;
  checked: boolean;
  unchanged: boolean;
  disabled: boolean;
  onChange: (trim: boolean) => void;
}) {
  const id = useId();
  const { data } = usePixelStats(preview, true);
  const art = data && visibleSize(data);
  const small =
    data !== undefined &&
    art !== undefined &&
    Math.max(art.width / data.width, art.height / data.height) < wellFilled;
  let hint = "Trims empty edges so the art is as large as it can be";
  if (checked && unchanged) {
    hint = "On · the art already fills the frame";
  } else if (!detailed) {
    hint = "This image has no extra pixels, so larger art would look blurry";
  } else if (!checked && small) {
    hint = `The art is only ${dims(art)}. Turn on for a larger, sharper sprite.`;
  }
  return (
    <div className="editor-palette-toggle">
      <label htmlFor={id} data-weight="regular">
        <b>Fill the frame</b>
        <small>{hint}</small>
      </label>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled || (!detailed && !checked)}
        onCheckedChange={(next) => {
          onChange(next);
        }}
      />
    </div>
  );
}

function ValidationNotice({
  problem,
  savedLabel,
  preview,
  previewError,
  pending,
  crop,
  framing,
  merged,
  locked,
  unchanged,
}: {
  problem: GridProblem | undefined;
  savedLabel: string | undefined;
  preview: GridPreview;
  previewError: unknown;
  pending: boolean;
  crop: boolean;
  framing: boolean;
  /** The grid has other cells than the target, so cells do not map 1:1. */
  merged: boolean;
  /** A palette decides the colors. */
  locked: boolean;
  /** The preview has exactly the pixels of the open image. */
  unchanged: boolean;
}) {
  const { data } = preview;
  if (problem !== undefined) {
    return (
      <Notice tone="danger" title={problem.title} role="alert">
        {problem.detail}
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
    return (
      <Notice tone="muted" title="Preparing the preview…">
        The canvas updates when it is ready.
      </Notice>
    );
  }
  if (savedLabel !== undefined) {
    return (
      <Notice
        tone="success"
        title={`${dims(data.settings.targetSize)} · saved`}
      >
        {savedLabel} already has exactly these pixels.
      </Notice>
    );
  }
  if (crop) {
    return (
      <Notice tone="warning" title="Crop boundary shown">
        Crop cuts visible pixels. Pad keeps the full silhouette.
      </Notice>
    );
  }
  const method = data.sampling?.method ?? "grid";
  let detail = samplingDescriptions[method];
  if (unchanged) {
    detail = "Every pixel stays as it is.";
  } else if (data.settings.fit === "pad" && framing) {
    detail = "Transparent padding keeps the aspect ratio.";
  } else if (method === "grid" && merged) {
    detail = samplingDescriptions.merged;
  } else if (method === "palette" && locked) {
    detail = "Each sprite pixel uses one of the palette’s colors.";
  }
  return (
    <Notice
      tone="success"
      title={`${dims(data.settings.targetSize)} · ready to apply`}
    >
      {detail}
    </Notice>
  );
}

function applyLabel({
  pending,
  framing,
  fit,
}: {
  pending: boolean;
  framing: boolean;
  fit: Fit;
}) {
  if (pending) {
    return "Applying…";
  }
  return framing ? `Apply ${fit}` : "Apply grid";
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

/** A grid reviewed in Jobs was measured on an image of another size. */
function jobsGridMisses(
  { gridStart, input: opened }: ReturnType<typeof useEditorEnv>,
  resultId: string,
  input: Size
) {
  return (
    Boolean(gridStart?.manualGrid) &&
    resultId !== opened.resultId &&
    !sameDimensions(input, opened)
  );
}

function useGridMeasurement(
  inspection: PixelGridInspection,
  resultId: string,
  start: GridStart | undefined,
  applied: boolean
) {
  const env = useEditorEnv();
  const { store } = env;
  const input = gridInput(inspection);
  const previous = store.get().gridMeasurement;
  const previousSettings = previous?.grid.get();
  const sameSize = previous !== undefined && sameDimensions(previous, input);
  const keepManual = sameSize && previousSettings?.manual === true;
  const dropJobsGrid = !applied && jobsGridMisses(env, resultId, input);
  const manualStart = dropJobsGrid ? recipeStart(inspection) : start;
  const defaults = gridFields(
    inspection.detectedGrid,
    manualStart?.manualGrid ?? null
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

function useGridStart(inspection: PixelGridInspection) {
  const { gridStart } = useEditorEnv();
  const { steps, edited } = useEditorCurrent();
  return useMemo(() => {
    const recipe = recipeStart(inspection);
    // A grid reviewed in Jobs belongs to the image the editor opened with.
    return (
      sessionStart(steps) ??
      (edited ? (recipe ?? gridStart) : (gridStart ?? recipe))
    );
  }, [inspection, gridStart, steps, edited]);
}

function useGridSave() {
  const { editing, styles } = useEditorEnv();
  const queries = useQueryClient();
  return useEditorSave(
    editing.applyPixelGrid.mutationOptions({
      networkMode: "always",
      onError: (error) => {
        if (error instanceof ORPCError && error.code === "STALE_PREVIEW") {
          void queries.invalidateQueries({
            queryKey: styles.listPalettes.key({ type: "query" }),
          });
          void queries.invalidateQueries({
            queryKey: editing.previewPixelGrid.key({ type: "query" }),
          });
        }
      },
    }),
    (saved, variables) => ({
      tool: "grid",
      label: gridLabel(saved.candidate, variables.grid),
      result: saved.candidate,
      grid: gridStartOf(variables.grid),
    })
  );
}

function useSettledGridPreview(
  request: ApplyPixelGridInput | undefined,
  palette: Palette | null
) {
  const { editing } = useEditorEnv();
  const input = useMemo(
    () => (request === undefined ? undefined : { request, palette }),
    [request, palette]
  );
  const settled = useSettledPreviewInput(
    input,
    editing.previewPixelGrid.key({ type: "query" })
  );
  const preview = useGridPreview(settled);
  return {
    settled,
    preview,
    error: input === settled ? preview.error : null,
    settling: input !== settled,
    pending: input !== settled || preview.isFetching,
  };
}

/** The Target Size and the grid of the open image, unsaved until Apply. */
function useGridDraft(inspection: PixelGridInspection) {
  const { target, projectId } = useEditorEnv();
  const { result, steps } = useEditorCurrent();
  const start = useGridStart(inspection);
  const { resultId } = result;
  const { grid, settings, defaults, manualReset } = useGridMeasurement(
    inspection,
    resultId,
    start,
    steps.at(-1)?.tool === "grid"
  );
  const input = gridInput(inspection);
  const [keptTarget, setKeptTarget] = useToolSettings("grid");
  const initial = useMemo(
    () => initialTarget(target, input, start),
    [target, input, start]
  );
  const draft = keptTarget ?? initial;
  const request = useMemo(
    () => gridRequest(projectId, resultId, inspection, settings, draft),
    [projectId, resultId, inspection, settings, draft]
  );
  const targetSize = {
    width: numericValue(draft.width),
    height: numericValue(draft.height),
  };
  return {
    result,
    steps,
    input,
    grid,
    settings,
    manualReset,
    draft,
    request,
    targetSize,
    targetValid:
      isTargetEdge(targetSize.width) && isTargetEdge(targetSize.height),
    edited:
      targetKey(draft) !== targetKey(initial) || !sameGrid(settings, defaults),
    setTarget: (patch: Partial<TargetDraft>) => {
      setKeptTarget({ ...draft, ...patch });
    },
    reset: () => {
      grid.setState(() => defaults);
      setKeptTarget(undefined);
    },
  };
}

/** A saved result that no longer reads can be made again. */
function useReadable(found: Candidate | undefined, rival: Candidate) {
  const { isError } = useResultImage(found ?? rival);
  return isError ? undefined : found;
}

/** The image that could already be the previewed sprite. After a Scale the
 * image it was made from still has this size, also in a later session. */
function savedRival(
  { result, targetSize }: ReturnType<typeof useGridDraft>,
  { input, identity }: Pick<EditorEnv, "input" | "identity">,
  madeFrom: Candidate | undefined
) {
  // A correction stays on its Revision.
  const earlier = identity.kind === "revision" ? undefined : madeFrom;
  const found = [result, input, earlier].find(
    (candidate) =>
      candidate?.width === targetSize.width &&
      candidate.height === targetSize.height
  );
  return { rival: found ?? result, sized: found !== undefined };
}

/** The saved image that already has exactly the previewed pixels. */
function useSavedTwin(
  grid: ReturnType<typeof useGridDraft>,
  inspection: PixelGridInspection,
  shown:
    | { targetSha256: string; targetPng: string; inputCandidate: Candidate }
    | undefined
) {
  const { store, input, catalog, projectId, identity } = useEditorEnv();
  const savedResults = useSavedResults(grid.result);
  const { rival, sized } = savedRival(
    grid,
    { input, identity },
    shown?.inputCandidate
  );
  const image = useResultImage(rival);
  // Cutout leaves colors under transparent pixels and a native sprite is
  // encoded anew, so the files can differ while the images do not.
  const { same: unchanged, comparing } = useSamePixels(
    sized ? shown?.targetPng : undefined,
    image.data
  );
  const found =
    savedResults.find((result) => result.sha256 === shown?.targetSha256) ??
    (unchanged ? rival : undefined);
  const twin = useReadable(found, rival);
  const current = twin?.resultId === grid.result.resultId;
  const { data: scalable = false } = useQuery(
    catalog.record.queryOptions({
      input: { projectId, resultId: grid.result.resultId },
      retry: false,
      networkMode: "always",
      select: (record) => record.hasScaleInput,
    })
  );
  // Scale needs a saved grid for some raw images, so those can save one that
  // changes nothing.
  const gridded =
    (current && scalable) ||
    inspection.startingSettings !== undefined ||
    grid.steps.some((step) => step.tool === "grid") ||
    (twin !== undefined &&
      !current &&
      (unchanged || twin.resultId !== input.resultId));
  return {
    twin,
    /** Not known yet whether there is anything new to save. */
    comparing,
    /** The canvas shows the current result itself. */
    current,
    savedId: gridded ? twin?.resultId : undefined,
    /** Other saved results stay behind a button; nothing is saved again. */
    handleShowSaved:
      twin === undefined || current || !gridded
        ? undefined
        : () => {
            store.setState((state) =>
              showResult(state, input, {
                tool: "grid",
                label: `Grid ${dims(twin)}`,
                result: twin,
              })
            );
          },
  };
}

function useGridEditor(inspection: PixelGridInspection) {
  const grid = useGridDraft(inspection);
  const { draft, request, settings, input, targetSize, targetValid } = grid;
  const palette = useGridPalette(draft.paletteId);
  const settledPreview = useSettledGridPreview(request, palette.selected);
  const { preview, pending } = settledPreview;
  const apply = useGridSave();
  // A refetch keeps the settled image on screen.
  const shown =
    settledPreview.settling || preview.isPlaceholderData
      ? undefined
      : preview.data;
  const { data } = preview;
  const detected = detectionForPreview(draft, preview, inspection);
  const saved = useSavedTwin(grid, inspection, shown);
  const savedLabel = useResultLabel(saved.twin ?? grid.result);
  const canApply = [
    palette.valid,
    preview.isSuccess,
    !preview.isPlaceholderData,
    !pending,
    !apply.saving,
    !saved.comparing,
    saved.savedId === undefined,
  ].every(Boolean);
  return {
    ...grid,
    ...settledPreview,
    ...saved,
    savedLabel: saved.savedId === undefined ? undefined : savedLabel,
    palette,
    apply,
    detected,
    loading: settledPreview.error === null && shown === undefined,
    canApply,
    area: draft.sampling === "area",
    /** The result had too few pixels to pick whole colors from. */
    blended:
      saved.twin === undefined &&
      settledPreview.preview.data?.sampling?.method === "area",
    /** A palette decides the colors. */
    locked: draft.paletteId !== "" || inspection.inheritedPalette !== null,
    /** Colors and Fill the frame apply only without a pixel grid. */
    gridless:
      draft.sampling === "area" || (!settings.manual && detected === null),
    fields: settings.manual ? settings : gridFields(detected),
    otherCells: otherCells(
      draft.sampling === "area" ? null : (manualGrid(settings) ?? detected),
      input,
      targetValid ? targetSize : undefined
    ),
    crop: data?.settings.silhouetteCropped === true,
    framing: targetValid && aspectDiffers(input, targetSize),
    problem:
      request === undefined ? settingsProblem(targetValid, input) : undefined,
    // Pixels that are saved already are not lost, whichever result has them.
    unapplied: grid.edited && saved.savedId === undefined,
    handleTarget: (patch: Partial<TargetDraft>) => {
      apply.reset();
      grid.setTarget(patch);
    },
    setGrid: (next: GridSettings) => {
      apply.reset();
      grid.grid.setState(() => next);
    },
    handleReset: () => {
      apply.reset();
      grid.reset();
    },
    save: async () =>
      canApply &&
      request !== undefined &&
      data !== undefined &&
      (await didSave(
        async () =>
          await apply.mutateAsync({
            grid: request,
            expectedPalette: data.settings.palette,
          })
      )),
  };
}

type GridController = ReturnType<typeof useGridEditor>;

function GridSection({ grid }: { grid: GridController }) {
  const { fields, settings, detected, targetValid, targetSize, draft, apply } =
    grid;
  return (
    <>
      <PitchSection
        fields={fields}
        manualReset={grid.manualReset}
        disabled={apply.saving}
        onEdit={(patch) => {
          grid.setGrid(editGridSettings(fields, patch));
        }}
        onAutomatic={() => {
          grid.setGrid(gridFields(detected));
        }}
      >
        <PitchHint
          manual={manualGrid(settings)}
          detected={detected}
          input={grid.input}
          target={
            targetValid ? { size: targetSize, fit: draft.fit } : undefined
          }
        />
      </PitchSection>
      <GridGuideSection
        value={draft.guideRevisionId}
        disabled={apply.saving}
        onChange={(guideRevisionId) => {
          grid.handleTarget({ guideRevisionId });
        }}
      />
    </>
  );
}

function SamplingSection({ grid }: { grid: GridController }) {
  return (
    <InspectorSection label="SAMPLING">
      <Segmented
        label="Grid sampling"
        value={grid.draft.sampling ?? "auto"}
        options={[
          ["auto", "Auto"],
          ["area", "Area sampling"],
        ]}
        disabled={grid.apply.saving}
        onChange={(sampling) => {
          grid.handleTarget({ sampling });
        }}
      />
      <Hint>
        {grid.area
          ? "Shrinks by the area each sprite pixel covers, even when the image has its own grid."
          : "Uses the image’s own pixel grid."}
      </Hint>
    </InspectorSection>
  );
}

function GridInspector({
  grid,
  inherited,
}: {
  grid: GridController;
  inherited: string | undefined;
}) {
  const { draft, targetSize, targetValid, framing, area, apply, palette } =
    grid;
  const { manual } = grid.settings;
  const sourceRatio = sourcePixelsPerSpritePixel(
    grid.input,
    targetSize,
    draft.fit
  );
  const header = inspectorHeader(
    framing,
    targetValid,
    targetSize,
    area ? { badge: "area", tone: "muted" } : gridBadge(manual, grid.detected)
  );
  return (
    <InspectorPanel
      title={header.title}
      badge={header.badge}
      badgeTone={header.tone}
    >
      <TargetSection
        draft={draft}
        targetValid={targetValid}
        disabled={apply.saving}
        onTarget={grid.handleTarget}
      >
        {grid.otherCells && (
          <CellSuggestion
            cells={grid.otherCells}
            target={targetSize}
            disabled={apply.saving}
            onUse={() => {
              const { preset, width, height } = targetDraft(
                grid.otherCells ?? targetSize
              );
              grid.handleTarget({ preset, width, height });
            }}
          />
        )}
        {grid.gridless && (
          <FillFrame
            preview={grid.preview.data?.targetPng}
            detailed={!(sourceRatio < detailedSource)}
            checked={draft.trim === true}
            unchanged={grid.preview.data?.sampling?.trim === "notNeeded"}
            disabled={apply.saving}
            onChange={(trim) => {
              grid.handleTarget({ trim });
            }}
          />
        )}
        {grid.gridless && losesDetail(targetSize, sourceRatio) && (
          <Hint tone="warning">
            Thin parts can disappear at {dims(targetSize)}. A larger target
            keeps more detail.
          </Hint>
        )}
      </TargetSection>
      {framing && (
        <FramingSection
          fit={draft.fit}
          request={grid.settled}
          onTarget={grid.handleTarget}
        />
      )}
      {(!grid.gridless || area) && <SamplingSection grid={grid} />}
      {grid.gridless && draft.paletteId === "" && inherited === undefined && (
        <ColorsSection
          value={draft.colors}
          blended={grid.blended}
          disabled={apply.saving}
          onChange={(colors) => {
            grid.handleTarget({ colors });
          }}
        />
      )}
      {!area && <GridSection grid={grid} />}
      <PaletteSection
        value={draft.paletteId}
        inherited={inherited}
        palettes={palette.entries}
        pending={palette.pending}
        readFailed={palette.readFailed}
        disabled={apply.saving}
        onChange={(paletteId) => {
          grid.handleTarget({ paletteId });
        }}
      />
      <InspectorSection label="RESULT">
        <ValidationNotice
          problem={grid.problem}
          savedLabel={grid.savedLabel}
          preview={grid.preview}
          previewError={grid.error}
          pending={grid.pending}
          crop={grid.crop}
          framing={framing}
          merged={grid.otherCells !== undefined}
          locked={grid.locked}
          unchanged={grid.current}
        />
        {apply.isError && (
          <Notice tone="danger" title="Not applied" role="alert">
            {gridMessage(apply.error, "Could not prepare the grid.")}
          </Notice>
        )}
      </InspectorSection>
      <InspectorActions>
        <ActionButton
          variant="secondary"
          disabled={!grid.edited || apply.saving}
          onClick={grid.handleReset}
        >
          Reset
        </ActionButton>
        {grid.savedLabel !== undefined && grid.handleShowSaved ? (
          <ActionButton onClick={grid.handleShowSaved}>
            Go back to {grid.savedLabel}
          </ActionButton>
        ) : (
          <ActionButton
            disabled={!grid.canApply}
            onClick={() => {
              void grid.save();
            }}
          >
            {applyLabel({
              pending: apply.isPending,
              framing,
              fit: draft.fit,
            })}
          </ActionButton>
        )}
      </InspectorActions>
    </InspectorPanel>
  );
}

function GridEditor({
  inspection,
  png,
}: {
  inspection: PixelGridInspection;
  png: string;
}) {
  const { identity, input } = useEditorEnv();
  const grid = useGridEditor(inspection);
  const { area, pending, targetSize, targetValid, savedLabel } = grid;
  const overlay = useGridOverlay(grid.grid, grid.detected);
  useReportUnapplied("grid", grid.unapplied);
  const { twin, handleShowSaved: handleShow } = grid;
  let change: PendingChange | undefined;
  if (twin !== undefined && handleShow !== undefined) {
    change = {
      kind: "saved",
      result: twin,
      // The opened Revision is approved already.
      show:
        identity.kind === "revision" && twin.resultId === input.resultId
          ? undefined
          : handleShow,
    };
  } else if (!grid.current && (grid.edited || grid.preview.isSuccess)) {
    change = {
      kind: "preview",
      label: targetValid
        ? `a ${dims(targetSize)} grid preview`
        : "changed grid settings",
      ready: grid.canApply,
      apply: grid.save,
    };
  }
  return (
    <EditorFrame
      tool="grid"
      loading={grid.loading}
      pending={change}
      status={gridStatus({
        problem: grid.problem,
        applying: grid.apply.isPending,
        crop: grid.crop,
        pending,
        fields: grid.fields,
        area,
        targetSize,
        savedLabel,
      })}
      before={gridBeforePane({
        inspection,
        sourceId: grid.result.sourceId,
        input: grid.input,
        png,
        overlay: area ? undefined : overlay,
        manual: grid.settings.manual,
      })}
      after={gridAfterPane({
        preview: grid.preview,
        previewError: grid.error,
        request: grid.request,
        targetSize,
        targetValid,
        savedLabel,
      })}
      dockHint={targetValid ? dims(targetSize) : undefined}
      inspector={
        <GridInspector
          grid={grid}
          inherited={inspection.inheritedPalette?.name}
        />
      }
    />
  );
}

const tooLarge = (error: unknown) =>
  error instanceof ORPCError && error.code === "PROCESSING_LIMIT";

function inspectingMessage(
  inspection: { isError: boolean; error: unknown },
  png: { isError: boolean },
  size: { width: number; height: number }
) {
  if (tooLarge(inspection.error)) {
    return `Grid takes up to 16.7 million pixels, such as 4096×4096. This PNG is ${dims(size)}. Import a smaller copy to make a sprite.`;
  }
  if (inspection.isError) {
    return gridMessage(inspection.error, "Could not inspect the Source grid.");
  }
  return png.isError
    ? "Source preview unavailable."
    : "Inspecting Source grid…";
}

export function GridTool() {
  const env = useEditorEnv();
  const { result } = useEditorCurrent();
  const image = useResultImage(result);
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
  // The panel explains a damaged result; its Source is not to blame.
  const message = isDamaged(image)
    ? "Can’t show this image."
    : inspectingMessage(inspection, png, result);
  return (
    <EditorFrame
      tool="grid"
      loading={!failed}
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
                {!tooLarge(inspection.error) && (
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
                )}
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
