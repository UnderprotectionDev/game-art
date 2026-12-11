import {
  applyPixelGridInputSchema,
  pixelGridErrorSchema,
  pixelGridErrors,
} from "@gameartcraft/contracts";
import type {
  ApplyPixelGridInput,
  Candidate,
  GridPreview,
  PixelGridInspection,
  PixelGridResult,
  ResultMetadata,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { NumberField } from "@gameartcraft/ui/components/number-field";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/store";
import { useId } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import {
  gridIsValid,
  initialGridSettings,
  manualGrid,
  numericValue,
} from "../../image-viewer/store/grid-settings";
import type { GridSettings } from "../../image-viewer/store/grid-settings";
import {
  GridMeasurementFields,
  GridFitField,
} from "../../image-viewer/ui/grid-fields";
import { ImageViewer } from "../../image-viewer/ui/image-viewer";
import { IntegerScaleControls } from "./integer-scale";

type Editing = Pick<
  CoreQueryUtils["editing"],
  | "inspectPixelGrid"
  | "gridInputPreview"
  | "applyPixelGrid"
  | "listPixelGridResults"
  | "pixelGridPreview"
  | "applyIntegerScale"
  | "listIntegerScaleResults"
  | "integerScalePreview"
>;
interface Props {
  editing: Editing;
  styles: Pick<CoreQueryUtils["styles"], "listPalettes">;
  projectId: string;
  input: ResultMetadata;
  startingRevisionPng?: string;
  initialTarget?: ApplyPixelGridInput["targetSize"];
  openLabel?: string;
  initiallyOpen?: boolean;
  reviewed?: { request: ApplyPixelGridInput; preview: GridPreview };
  renderApproval?: (candidate: Candidate, png: string) => ReactNode;
  approvedCandidateIds?: ReadonlySet<string>;
}

interface GridDraft {
  width: string;
  height: string;
  fit: ApplyPixelGridInput["fit"];
  paletteId: string;
  alphaThreshold: string;
}

function initialGridDraft(
  target: Props["initialTarget"],
  request?: Pick<
    ApplyPixelGridInput,
    "targetSize" | "fit" | "alphaThreshold"
  > & {
    paletteId?: string | null;
  }
): GridDraft {
  return {
    width: String(request?.targetSize.width ?? target?.width ?? 32),
    height: String(request?.targetSize.height ?? target?.height ?? 32),
    fit: request?.fit ?? "pad",
    paletteId: request?.paletteId ?? "",
    alphaThreshold: request?.alphaThreshold?.toString() ?? "",
  };
}

function message(error: unknown, fallback: string) {
  const code = pixelGridErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? pixelGridErrors[code.data].message : fallback;
}

function SavedGridResult({
  editing,
  projectId,
  result,
  renderApproval,
  approvedCandidateIds,
}: {
  editing: Editing;
  projectId: string;
  result: PixelGridResult;
  approvedCandidateIds?: ReadonlySet<string>;
  renderApproval?: Props["renderApproval"];
}) {
  const preview = useQuery(
    editing.pixelGridPreview.queryOptions({
      input: { projectId, resultId: result.candidate.resultId },
      retry: false,
      networkMode: "always",
    })
  );
  const { settings, candidate } = result;
  const grid = settings.manualGrid ?? settings.detectedGrid;
  return (
    <figure className="border-workbench-divider rounded-card space-y-2 border p-3">
      <figcaption className="space-y-1">
        <p>
          {approvedCandidateIds?.has(candidate.resultId) === true
            ? "Approved as Revision"
            : "Pending approval"}
        </p>
        {preview.isFetchedAfterMount && preview.isSuccess && (
          <p>
            Result {candidate.width} × {candidate.height} px
          </p>
        )}
        <p className="text-caption">
          {settings.fit === "pad"
            ? "Transparent padding (aspect preserved)"
            : "Explicit crop (aspect preserved)"}
        </p>
        {settings.detectedGrid === null && (
          <output>
            {settings.manualGrid === null
              ? "Grid uncertain — area-sampled candidate; review required."
              : "Grid uncertain — manual grid applied; review required."}
          </output>
        )}
        {grid !== null && (
          <p className="text-caption">
            {settings.manualGrid === null ? "Estimated" : "Manual"} pitch X{" "}
            {grid.pitchX}, Y {grid.pitchY} · phase X {grid.phaseX}, Y{" "}
            {grid.phaseY}
          </p>
        )}
        {settings.silhouetteCropped && (
          <p role="alert">Visible silhouette cropped — review required.</p>
        )}
        {settings.palette && <p>Palette Lock: {settings.palette.name}</p>}
        {settings.alphaThreshold !== null && (
          <p>Alpha threshold: {settings.alphaThreshold}</p>
        )}
        <p className="text-caption break-all">Result: {candidate.imagePath}</p>
      </figcaption>
      {!preview.isFetchedAfterMount && <output>Loading grid result…</output>}
      {preview.isFetchedAfterMount && preview.isError && (
        <p role="alert">Saved grid result preview unavailable.</p>
      )}
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <>
          <p>
            Target Size {settings.targetSize.width} ×{" "}
            {settings.targetSize.height} px
          </p>
          <ImageViewer
            width={candidate.width}
            height={candidate.height}
            src={preview.data}
            label="Grid result view"
            canvasLabel="Grid correction result preview"
            identity={candidate.resultId}
          />
          {renderApproval?.(candidate, preview.data)}
          <IntegerScaleControls
            editing={editing}
            projectId={projectId}
            candidate={candidate}
            renderApproval={renderApproval}
            approvedCandidateIds={approvedCandidateIds}
          />
        </>
      )}
    </figure>
  );
}

function SavedResults({
  editing,
  projectId,
  resultId,
  renderApproval,
  approvedCandidateIds,
}: {
  editing: Editing;
  projectId: string;
  resultId: string;
  approvedCandidateIds?: ReadonlySet<string>;
  renderApproval?: Props["renderApproval"];
}) {
  const results = useQuery(
    editing.listPixelGridResults.queryOptions({
      input: { projectId },
      retry: false,
      networkMode: "always",
    })
  );
  return (
    <>
      {results.isFetchedAfterMount && results.isError && (
        <p role="alert">
          {message(results.error, "Could not read grid results.")}
        </p>
      )}
      {results.isFetchedAfterMount &&
        results.isSuccess &&
        results.data
          .filter((result) => result.settings.inputResultId === resultId)
          .map((result) => (
            <SavedGridResult
              key={result.candidate.resultId}
              editing={editing}
              projectId={projectId}
              result={result}
              approvedCandidateIds={approvedCandidateIds}
              renderApproval={renderApproval}
            />
          ))}
    </>
  );
}

function gridInput(inspection: PixelGridInspection) {
  return inspection.preparationInput ?? inspection.source;
}

function GridSourceEvidence({
  inspection,
}: {
  inspection: PixelGridInspection;
}) {
  return (
    <>
      <p className="text-caption">
        Immutable Source {inspection.source.width} × {inspection.source.height}{" "}
        px
      </p>
      {inspection.preparationInput !== undefined && (
        <p className="text-caption">
          Background-prepared input {inspection.preparationInput.width} ×{" "}
          {inspection.preparationInput.height} px
        </p>
      )}
    </>
  );
}

function SourcePreview({
  store,
  inspection,
  src,
  unavailable,
}: {
  store: Store<GridSettings>;
  inspection: PixelGridInspection;
  src: string | undefined;
  unavailable: boolean;
}) {
  if (src !== undefined) {
    return (
      <ImageViewer
        width={gridInput(inspection).width}
        height={gridInput(inspection).height}
        src={src}
        label={
          inspection.preparationInput === undefined
            ? "Source view"
            : "Background-prepared input view"
        }
        canvasLabel={
          inspection.preparationInput === undefined
            ? "Source grid overlay"
            : "Background-prepared input grid overlay"
        }
        identity={
          inspection.preparationInput?.resultId ?? inspection.source.sourceId
        }
        gridStore={store}
        detectedGrid={inspection.detectedGrid}
      />
    );
  }
  if (unavailable) {
    return <p role="alert">Source preview unavailable.</p>;
  }
  return <output>Loading Source preview…</output>;
}

function GridDetectionNotice({
  detected,
  skipped,
}: {
  detected: PixelGridInspection["detectedGrid"];
  skipped: boolean;
}) {
  if (skipped) {
    return (
      <p>
        Starting preview has no grid correction. Applying a grid correction will
        run detection or use your manual grid.
      </p>
    );
  }
  if (detected === null) {
    return (
      <output>
        Grid uncertain — review the estimate or enter a manual grid.
      </output>
    );
  }
  return (
    <p>
      Estimated grid: X {detected.pitchX}, Y {detected.pitchY} px; phase X{" "}
      {detected.phaseX}, Y {detected.phaseY}. Review required.
    </p>
  );
}

function gridThreshold(inspection: PixelGridInspection, draft: GridDraft) {
  return inspection.preparationInput !== undefined ||
    draft.alphaThreshold === ""
    ? null
    : numericValue(draft.alphaThreshold);
}
function gridThresholdField(
  inspection: PixelGridInspection,
  field: () => ReactNode
): ReactNode {
  return inspection.preparationInput === undefined ? field() : null;
}
function GridControls({
  editing,
  styles,
  projectId,
  input,
  initialTarget,
  startingRevisionPng,
  inspection,
  reviewed,
  inputPng,
  inputUnavailable,
  renderApproval,
  approvedCandidateIds,
}: Props & {
  inspection: PixelGridInspection;
  inputPng: string | undefined;
  inputUnavailable: boolean;
}) {
  const startingSettings = reviewed?.request ?? inspection.startingSettings;
  const store = useCreateStore(
    initialGridSettings(inspection.detectedGrid, startingSettings?.manualGrid)
  );
  const grid = useSelector(store);
  const client = useQueryClient();
  const resultList = editing.listPixelGridResults.queryOptions({
    input: { projectId },
    retry: false,
    networkMode: "always",
  });
  const palettes = useQuery(
    styles.listPalettes.queryOptions({
      input: { projectId },
      retry: false,
      networkMode: "always",
    })
  );
  const apply = useMutation(
    editing.applyPixelGrid.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await client.invalidateQueries({ queryKey: resultList.queryKey });
      },
    })
  );
  const parseDraft = (
    draft: GridDraft,
    manual: ApplyPixelGridInput["manualGrid"]
  ) =>
    applyPixelGridInputSchema.safeParse({
      projectId,
      resultId: input.resultId,
      targetSize: {
        width: numericValue(draft.width),
        height: numericValue(draft.height),
      },
      manualGrid: manual,
      fit: draft.fit,
      paletteId: draft.paletteId || null,
      alphaThreshold: gridThreshold(inspection, draft),
    });
  const validateDraft = ({ value }: { value: GridDraft }) =>
    parseDraft(value, null).success
      ? undefined
      : "Enter valid target dimensions.";
  const form = useForm({
    defaultValues: initialGridDraft(initialTarget, startingSettings),
    validators: { onMount: validateDraft, onChange: validateDraft },
    onSubmit: ({ value }) => {
      const manual = manualGrid(store.get());
      const parsed = parseDraft(value, manual);
      if (
        parsed.success &&
        (manual === null ||
          gridIsValid(
            manual,
            gridInput(inspection).width,
            gridInput(inspection).height
          )) &&
        !apply.isPending &&
        inputPng !== undefined
      ) {
        apply.mutate(parsed.data);
      }
    },
  });
  const draft = useSelector(form.store, (state) => state.values);
  const canSubmit = useSelector(form.store, (state) => state.canSubmit);
  const paletteId = useId();
  const updateText = (
    key: "width" | "height" | "paletteId" | "alphaThreshold",
    value: string
  ) => {
    apply.reset();
    form.setFieldValue(key, value);
  };
  const updateFit = (value: GridDraft["fit"]) => {
    apply.reset();
    form.setFieldValue("fit", value);
  };
  const draftField = (
    key: "width" | "height" | "alphaThreshold",
    label: string,
    min: number,
    max: number
  ) => (
    <NumberField
      label={label}
      step={1}
      value={draft[key]}
      min={min}
      max={max}
      disabled={apply.isPending}
      onChange={(value) => {
        updateText(key, value);
      }}
    />
  );
  const manual = manualGrid(grid);
  const valid =
    canSubmit &&
    (manual === null ||
      gridIsValid(
        manual,
        gridInput(inspection).width,
        gridInput(inspection).height
      ));
  const detected = inspection.detectedGrid;
  const inputReady = inputPng !== undefined;
  const canApply = valid && !apply.isPending && inputReady;
  const available =
    palettes.isFetchedAfterMount && palettes.isSuccess ? palettes.data : [];
  return (
    <div className="space-y-3">
      <GridSourceEvidence inspection={inspection} />
      <GridDetectionNotice
        detected={detected}
        skipped={reviewed?.preview.gridDetectionSkipped ?? false}
      />
      <SourcePreview
        store={store}
        inspection={inspection}
        src={inputPng}
        unavailable={inputUnavailable}
      />
      {startingRevisionPng !== undefined && (
        <div className="space-y-2">
          <p className="text-caption break-all">
            Starting approved Revision · {input.sha256}
          </p>
          <ImageViewer
            width={input.width}
            height={input.height}
            src={startingRevisionPng}
            identity={input.resultId}
            label="Approved Revision starting preview"
            canvasLabel="Editor starting approved Revision"
            initialZoom={1}
          />
        </div>
      )}
      {reviewed && (
        <div className="space-y-2">
          <p className="text-caption break-all">
            Starting prepared preview (not saved) ·{" "}
            {reviewed.preview.targetSha256}
          </p>
          <ImageViewer
            width={reviewed.preview.settings.targetSize.width}
            height={reviewed.preview.settings.targetSize.height}
            src={reviewed.preview.targetPng}
            identity={reviewed.preview.targetSha256}
            label="Selected prepared preview"
            canvasLabel="Editor starting prepared preview"
            initialZoom={1}
          />
        </div>
      )}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (canApply) {
            void form.handleSubmit();
          }
        }}
      >
        <p className="text-caption">Target Size (pixels)</p>
        <div className="grid grid-cols-2 gap-2">
          {draftField("width", "Target width", 1, 128)}
          {draftField("height", "Target height", 1, 128)}
        </div>
        <GridMeasurementFields
          store={store}
          width={gridInput(inspection).width}
          height={gridInput(inspection).height}
          disabled={apply.isPending}
          onChange={() => {
            apply.reset();
          }}
        />
        <GridFitField
          value={draft.fit}
          disabled={apply.isPending}
          onChange={updateFit}
        />
        <Field>
          <FieldLabel htmlFor={paletteId}>Grid palette</FieldLabel>
          <NativeSelect
            id={paletteId}
            value={draft.paletteId}
            disabled={apply.isPending}
            onChange={(event) => {
              updateText("paletteId", event.target.value);
            }}
          >
            <NativeSelectOption value="">
              {inspection.inheritedPalette
                ? `Keep ${inspection.inheritedPalette.name} lock`
                : "No palette constraint"}
            </NativeSelectOption>
            {available.map((palette) => (
              <NativeSelectOption value={palette.id} key={palette.id}>
                {palette.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        {palettes.isError && <p role="alert">Saved palettes unavailable.</p>}
        {gridThresholdField(inspection, () =>
          draftField("alphaThreshold", "Alpha threshold (optional)", 0, 255)
        )}
        {!valid && (
          <p role="alert">
            Enter valid target dimensions, grid pitch and phase.
          </p>
        )}
        <Button type="submit" disabled={!canApply}>
          {apply.isPending ? "Preparing grid…" : "Apply grid correction"}
        </Button>
      </form>
      {apply.isError && (
        <p role="alert">
          {message(apply.error, "Could not prepare the grid.")}
        </p>
      )}
      {apply.isSuccess && <output>Grid correction saved.</output>}
      <SavedResults
        editing={editing}
        projectId={projectId}
        resultId={input.resultId}
        renderApproval={renderApproval}
        approvedCandidateIds={approvedCandidateIds}
      />
    </div>
  );
}

function ReadGridSource(props: Props & { inspection: PixelGridInspection }) {
  const inputPreview = useQuery(
    props.editing.gridInputPreview.queryOptions({
      input: { projectId: props.projectId, resultId: props.input.resultId },
      retry: false,
      networkMode: "always",
    })
  );
  return (
    <GridControls
      {...props}
      inputPng={
        inputPreview.isFetchedAfterMount && inputPreview.isSuccess
          ? inputPreview.data
          : undefined
      }
      inputUnavailable={inputPreview.isError}
    />
  );
}

function OpenGridEditor(props: Props) {
  const inspection = useQuery(
    props.editing.inspectPixelGrid.queryOptions({
      input: { projectId: props.projectId, resultId: props.input.resultId },
      retry: false,
      networkMode: "always",
    })
  );
  if (inspection.isFetchedAfterMount && inspection.isError) {
    return (
      <div className="space-y-2">
        <p role="alert">
          {message(inspection.error, "Could not inspect the Source grid.")}
        </p>
        <Button
          variant="secondary"
          onClick={() => {
            void inspection.refetch();
          }}
        >
          Retry grid detection
        </Button>
      </div>
    );
  }
  if (!inspection.isFetchedAfterMount || !inspection.isSuccess) {
    return <output>Inspecting Source grid…</output>;
  }
  return <ReadGridSource {...props} inspection={inspection.data} />;
}

export function PixelGridEditor(props: Props) {
  const store = useCreateStore({ open: props.initiallyOpen ?? false });
  const open = useSelector(store, (state) => state.open);
  const openLabel =
    props.openLabel ??
    (props.reviewed ? "Open in Editor" : "Correct pixel grid");
  return (
    <section
      aria-label="Pixel grid"
      className="border-workbench-divider space-y-3 border-t pt-3"
    >
      <Button
        type="button"
        variant="secondary"
        aria-expanded={open}
        onClick={() => {
          store.setState((state) => ({ open: !state.open }));
        }}
      >
        {open ? "Close grid editor" : openLabel}
      </Button>
      {open &&
        (props.reviewed ? (
          <GridControls
            {...props}
            inputPng={props.reviewed.preview.inputPng}
            inputUnavailable={false}
            inspection={{
              source: props.reviewed.preview.source,
              preparationInput: props.reviewed.preview.preparationInput,
              detectedGrid: props.reviewed.preview.settings.detectedGrid,
              inheritedPalette: props.reviewed.preview.settings.palette,
            }}
          />
        ) : (
          <OpenGridEditor {...props} />
        ))}
    </section>
  );
}
