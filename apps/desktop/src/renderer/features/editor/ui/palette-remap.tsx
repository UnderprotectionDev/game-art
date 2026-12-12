import {
  paletteRemapErrors,
  paletteRemapErrorSchema,
} from "@gameartcraft/contracts";
import type {
  ApplyPaletteRemapInput,
  Candidate,
  PaletteRemapInput,
  PaletteRemapResult,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { Swatches } from "@gameartcraft/ui/components/swatches";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { ImageViewer } from "../../image-viewer/ui/image-viewer";

type Editing = Pick<
  CoreQueryUtils["editing"],
  | "previewPaletteRemap"
  | "applyPaletteRemap"
  | "listPaletteRemapResults"
  | "paletteRemapPreview"
>;
type RenderApproval = (candidate: Candidate, png: string) => ReactNode;

function errorCode(error: unknown) {
  return paletteRemapErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
}

function message(error: unknown, fallback: string) {
  const code = errorCode(error);
  return code.success ? paletteRemapErrors[code.data].message : fallback;
}

function RemapPreview({
  editing,
  input,
  colors,
  candidate,
  pending,
  stale,
  onApply,
  onRefresh,
}: {
  editing: Editing;
  input: PaletteRemapInput;
  colors: string[];
  candidate: Candidate;
  pending: boolean;
  stale: boolean;
  onApply: (input: ApplyPaletteRemapInput) => void;
  onRefresh: () => void;
}) {
  const session = useId();
  const options = editing.previewPaletteRemap.queryOptions({
    input,
    networkMode: "always",
    retry: false,
    refetchOnMount: "always",
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
  const preview = useQuery({
    ...options,
    queryKey: [...options.queryKey, session, colors],
  });
  const ready =
    preview.isFetchedAfterMount &&
    preview.isSuccess &&
    !preview.isFetching &&
    !stale;
  return (
    <div className="space-y-3">
      {preview.isFetching && <output>Calculating palette remap…</output>}
      {preview.isError && (
        <p role="alert">
          {message(preview.error, "Could not preview the palette remap.")}
        </p>
      )}
      {ready && (
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <ImageViewer
            width={candidate.width}
            height={candidate.height}
            src={preview.data.beforePng}
            label="Before"
            canvasLabel="Before remap preview"
            identity={candidate.resultId}
          />
          <ImageViewer
            width={candidate.width}
            height={candidate.height}
            src={preview.data.afterPng}
            label="After — remapped to palette"
            canvasLabel="After remap preview"
            identity={candidate.resultId}
          />
        </div>
      )}
      {(preview.isError || stale) && (
        <Button
          type="button"
          variant="secondary"
          disabled={preview.isFetching || pending}
          onClick={() => {
            onRefresh();
            void preview.refetch();
          }}
        >
          Preview again
        </Button>
      )}
      <Button
        type="button"
        disabled={!ready || pending}
        onClick={() => {
          if (ready) {
            onApply({ remap: input, expectedSha256: preview.data.sha256 });
          }
        }}
      >
        {pending ? "Applying remap…" : "Apply remap"}
      </Button>
    </div>
  );
}

function SavedRemap({
  editing,
  projectId,
  result,
  renderApproval,
}: {
  editing: Editing;
  projectId: string;
  result: PaletteRemapResult;
  renderApproval?: RenderApproval;
}) {
  const preview = useQuery(
    editing.paletteRemapPreview.queryOptions({
      input: { projectId, resultId: result.candidate.resultId },
      networkMode: "always",
      retry: false,
    })
  );
  return (
    <figure className="border-workbench-divider rounded-card min-w-0 space-y-2 border p-3">
      <figcaption className="space-y-1">
        <p className="font-medium">
          Remapped candidate — {result.palette.name}
        </p>
        <p className="text-caption break-all">
          Result: {result.candidate.imagePath}
        </p>
      </figcaption>
      {!preview.isFetchedAfterMount && (
        <output>Loading remapped result…</output>
      )}
      {preview.isFetchedAfterMount && preview.isError && (
        <p role="alert">Saved remap result preview unavailable.</p>
      )}
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <>
          <p>Palette colors verified</p>
          <ImageViewer
            width={result.candidate.width}
            height={result.candidate.height}
            src={preview.data}
            label="Saved remap result"
            canvasLabel="Saved remap result preview"
            identity={result.candidate.resultId}
          />
          {renderApproval?.(result.candidate, preview.data)}
        </>
      )}
    </figure>
  );
}

export function PaletteRemap({
  editing,
  styles,
  projectId,
  candidate,
  renderApproval,
}: {
  editing: Editing;
  styles: Pick<CoreQueryUtils["styles"], "listPalettes">;
  projectId: string;
  candidate: Candidate;
  renderApproval?: RenderApproval;
}) {
  const selectId = useId();
  const queries = useQueryClient();
  const palettes = useQuery(
    styles.listPalettes.queryOptions({
      input: { projectId },
      networkMode: "always",
      retry: false,
    })
  );
  const resultList = editing.listPaletteRemapResults.queryOptions({
    input: { projectId },
    networkMode: "always",
    retry: false,
  });
  const results = useQuery(resultList);
  const apply = useMutation(
    editing.applyPaletteRemap.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({ queryKey: resultList.queryKey });
      },
    })
  );
  const stale =
    apply.error instanceof ORPCError && apply.error.code === "STALE_PREVIEW";
  const available =
    palettes.isFetchedAfterMount && palettes.isSuccess ? palettes.data : [];
  const form = useForm({ defaultValues: { paletteId: "" } });

  return (
    <section
      aria-label="Remap to palette"
      className="border-workbench-divider space-y-3 border-t pt-3"
    >
      <h3 className="font-medium">Remap to palette</h3>
      <p className="text-caption text-workbench-muted-text">
        Local — preview the nearest palette colors, then save a new candidate.
        The Source and transparency are preserved. Palette Lock is not changed.
      </p>
      {!palettes.isFetchedAfterMount && (
        <output>Reading palettes for remap…</output>
      )}
      {palettes.isFetchedAfterMount && palettes.isError && (
        <p role="alert">Could not read palettes for remap.</p>
      )}
      <form.Field name="paletteId">
        {(field) => {
          const selected = available.find(
            (palette) => palette.id === field.state.value
          );
          return (
            <div className="space-y-3">
              <Field>
                <FieldLabel htmlFor={selectId}>Remap palette</FieldLabel>
                <NativeSelect
                  id={selectId}
                  value={selected?.id ?? ""}
                  disabled={apply.isPending || available.length === 0}
                  className="w-full"
                  onChange={(event) => {
                    apply.reset();
                    field.handleChange(event.target.value);
                  }}
                >
                  <NativeSelectOption value="">
                    Choose a saved palette
                  </NativeSelectOption>
                  {available.map((palette) => (
                    <NativeSelectOption key={palette.id} value={palette.id}>
                      {palette.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                {selected && (
                  <Swatches
                    colors={selected.colors}
                    label="Remap palette colors"
                  />
                )}
              </Field>
              {selected && (
                <RemapPreview
                  key={selected.id}
                  editing={editing}
                  input={{
                    projectId,
                    resultId: candidate.resultId,
                    paletteId: selected.id,
                  }}
                  colors={selected.colors}
                  candidate={candidate}
                  pending={apply.isPending}
                  stale={stale}
                  onApply={(input) => {
                    apply.mutate(input);
                  }}
                  onRefresh={() => {
                    apply.reset();
                  }}
                />
              )}
            </div>
          );
        }}
      </form.Field>
      {apply.isError && (
        <p role="alert">
          {message(apply.error, "Could not save the remapped candidate.")}
        </p>
      )}
      {apply.isSuccess && <output>Remap candidate saved.</output>}
      {results.isFetchedAfterMount && results.isError && (
        <p role="alert">
          {message(results.error, "Could not read remapped candidates.")}
        </p>
      )}
      {results.isFetchedAfterMount &&
        results.isSuccess &&
        results.data
          .filter((result) => result.inputResultId === candidate.resultId)
          .map((result) => (
            <SavedRemap
              key={result.candidate.resultId}
              editing={editing}
              projectId={projectId}
              result={result}
              renderApproval={renderApproval}
            />
          ))}
    </section>
  );
}
