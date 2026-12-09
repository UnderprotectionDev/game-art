import {
  applyPixelGridInputSchema,
  pixelGridErrorSchema,
  pixelGridErrors,
} from "@gameartcraft/contracts";
import type {
  ApplyPixelGridInput,
  Candidate,
  PixelGridInspection,
  PixelGridResult,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Checkbox } from "@gameartcraft/ui/components/checkbox";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { PreviewWell } from "@gameartcraft/ui/components/preview-well";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/store";
import { useCallback, useId } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { connectGridCanvas } from "../canvas/grid-canvas";
import {
  gridIsValid,
  initialGridDraft,
  initialGridSettings,
  manualGrid,
  numericValue,
} from "../store/grid-settings";
import type { GridDraft, GridSettings } from "../store/grid-settings";
import { IntegerScaleControls } from "./integer-scale";

type Editing = Pick<
  CoreQueryUtils["editing"],
  | "inspectPixelGrid"
  | "gridSourcePreview"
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
  candidate: Candidate;
  initialTarget?: ApplyPixelGridInput["targetSize"];
}

function message(error: unknown, fallback: string) {
  const code = pixelGridErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? pixelGridErrors[code.data].message : fallback;
}

function SourceCanvas({
  store,
  inspection,
  src,
}: {
  store: Store<GridSettings>;
  inspection: PixelGridInspection;
  src: string;
}) {
  const attach = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (canvas !== null) {
        return connectGridCanvas(canvas, store, {
          width: inspection.source.width,
          height: inspection.source.height,
          detectedGrid: inspection.detectedGrid,
          src,
        });
      }
      return () => {
        /* No canvas attached. */
      };
    },
    [store, inspection, src]
  );
  return (
    <canvas
      ref={attach}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The live grid overlay is a Canvas 2D surface, not a static image.
      role="img"
      aria-label="Source grid overlay"
      width={256}
      height={256}
      className="bg-workbench-preview border-workbench-divider rounded-card w-full max-w-64 touch-none border [image-rendering:pixelated]"
    />
  );
}

function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  disabled,
  step,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min: number;
  max: number;
  disabled: boolean;
  step: number;
}) {
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type="number"
        step={step}
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </Field>
  );
}

function SavedGridResult({
  editing,
  projectId,
  result,
}: {
  editing: Editing;
  projectId: string;
  result: PixelGridResult;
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
        <p>Pending approval</p>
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
          <PreviewWell
            src={preview.data}
            alt="Grid correction result preview"
          />
          <IntegerScaleControls
            editing={editing}
            projectId={projectId}
            candidate={candidate}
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
}: {
  editing: Editing;
  projectId: string;
  resultId: string;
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
            />
          ))}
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
    return <SourceCanvas store={store} inspection={inspection} src={src} />;
  }
  if (unavailable) {
    return <p role="alert">Source preview unavailable.</p>;
  }
  return <output>Loading Source preview…</output>;
}

function GridControls({
  editing,
  styles,
  projectId,
  candidate,
  initialTarget,
  inspection,
}: Props & { inspection: PixelGridInspection }) {
  const store = useCreateStore(initialGridSettings(inspection.detectedGrid));
  const grid = useSelector(store);
  const form = useForm({ defaultValues: initialGridDraft(initialTarget) });
  const draft = useSelector(form.store, (state) => state.values);
  const client = useQueryClient();
  const resultList = editing.listPixelGridResults.queryOptions({
    input: { projectId },
    retry: false,
    networkMode: "always",
  });
  const source = useQuery(
    editing.gridSourcePreview.queryOptions({
      input: { projectId, resultId: candidate.resultId },
      retry: false,
      networkMode: "always",
    })
  );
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
  const manualId = useId();
  const fitId = useId();
  const paletteId = useId();
  const updateGrid = <Key extends keyof GridSettings>(
    key: Key,
    value: GridSettings[Key]
  ) => {
    apply.reset();
    store.setState((last) => ({ ...last, [key]: value }));
  };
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
  const gridField = (
    key: "pitchX" | "pitchY" | "phaseX" | "phaseY",
    label: string,
    min: number,
    max: number
  ) => (
    <NumberField
      label={label}
      step={0.25}
      value={grid[key]}
      min={min}
      max={max}
      disabled={apply.isPending}
      onChange={(value) => {
        updateGrid(key, value);
      }}
    />
  );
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
  const request = applyPixelGridInputSchema.safeParse({
    projectId,
    resultId: candidate.resultId,
    targetSize: {
      width: numericValue(draft.width),
      height: numericValue(draft.height),
    },
    manualGrid: manual,
    fit: draft.fit,
    paletteId: draft.paletteId || null,
    alphaThreshold:
      draft.alphaThreshold === "" ? null : numericValue(draft.alphaThreshold),
  });
  const valid =
    request.success &&
    (manual === null ||
      gridIsValid(manual, inspection.source.width, inspection.source.height));
  const detected = inspection.detectedGrid;
  const sourceReady = source.isFetchedAfterMount && source.isSuccess;
  const canApply = valid && !apply.isPending && sourceReady;
  const available =
    palettes.isFetchedAfterMount && palettes.isSuccess ? palettes.data : [];
  return (
    <div className="space-y-3">
      <p className="text-caption">
        Immutable Source {inspection.source.width} × {inspection.source.height}{" "}
        px
      </p>
      {detected === null ? (
        <output>
          Grid uncertain — review the estimate or enter a manual grid.
        </output>
      ) : (
        <p>
          Estimated grid: X {detected.pitchX}, Y {detected.pitchY} px; phase X{" "}
          {detected.phaseX}, Y {detected.phaseY}. Review required.
        </p>
      )}
      <SourcePreview
        store={store}
        inspection={inspection}
        src={sourceReady ? source.data : undefined}
        unavailable={source.isError}
      />
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (canApply && request.success) {
            apply.mutate(request.data);
          }
        }}
      >
        <p className="text-caption">Target Size (pixels)</p>
        <div className="grid grid-cols-2 gap-2">
          {draftField("width", "Target width", 1, 128)}
          {draftField("height", "Target height", 1, 128)}
        </div>
        <Field orientation="horizontal">
          <Checkbox
            id={manualId}
            checked={grid.manual}
            disabled={apply.isPending}
            onCheckedChange={(value) => {
              updateGrid("manual", value);
            }}
          />
          <FieldLabel htmlFor={manualId}>Manual grid</FieldLabel>
        </Field>
        {grid.manual && (
          <div className="grid grid-cols-2 gap-2">
            {gridField("pitchX", "Grid pitch X", 1, inspection.source.width)}
            {gridField("pitchY", "Grid pitch Y", 1, inspection.source.height)}
            {gridField(
              "phaseX",
              "Grid phase X",
              0,
              Math.max(0, Number(grid.pitchX) - 0.25)
            )}
            {gridField(
              "phaseY",
              "Grid phase Y",
              0,
              Math.max(0, Number(grid.pitchY) - 0.25)
            )}
            <p className="text-caption col-span-2">
              Enter the grid phase or drag the grid overlay.
            </p>
          </div>
        )}
        <Field>
          <FieldLabel htmlFor={fitId}>Aspect fit</FieldLabel>
          <NativeSelect
            id={fitId}
            value={draft.fit}
            disabled={apply.isPending}
            onChange={(event) => {
              updateFit(event.target.value === "crop" ? "crop" : "pad");
            }}
          >
            <NativeSelectOption value="pad">
              Pad — transparent
            </NativeSelectOption>
            <NativeSelectOption value="crop">
              Crop — may cut silhouette
            </NativeSelectOption>
          </NativeSelect>
        </Field>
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
        {draftField("alphaThreshold", "Alpha threshold (optional)", 0, 255)}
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
        resultId={candidate.resultId}
      />
    </div>
  );
}

function OpenGridEditor(props: Props) {
  const inspection = useQuery(
    props.editing.inspectPixelGrid.queryOptions({
      input: { projectId: props.projectId, resultId: props.candidate.resultId },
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
  return <GridControls {...props} inspection={inspection.data} />;
}

export function PixelGridEditor(props: Props) {
  const store = useCreateStore({ open: false });
  const open = useSelector(store, (state) => state.open);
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
        {open ? "Close grid editor" : "Correct pixel grid"}
      </Button>
      {open && <OpenGridEditor {...props} />}
    </section>
  );
}
