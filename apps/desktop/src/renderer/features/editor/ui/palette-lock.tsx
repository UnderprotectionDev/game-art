import {
  paletteLockErrors,
  paletteLockErrorSchema,
} from "@gameartcraft/contracts";
import type { Candidate, PaletteLockResult } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Checkbox } from "@gameartcraft/ui/components/checkbox";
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
  "applyPaletteLock" | "listPaletteLockResults" | "paletteLockPreview"
>;
type RenderApproval = (candidate: Candidate, png: string) => ReactNode;

function message(error: unknown, fallback: string) {
  const code = paletteLockErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? paletteLockErrors[code.data].message : fallback;
}

function SavedResult({
  editing,
  projectId,
  result,
  renderApproval,
}: {
  editing: Editing;
  projectId: string;
  result: PaletteLockResult;
  renderApproval?: RenderApproval;
}) {
  const preview = useQuery(
    editing.paletteLockPreview.queryOptions({
      input: { projectId, resultId: result.candidate.resultId },
      networkMode: "always",
      retry: false,
    })
  );
  return (
    <figure className="border-workbench-divider rounded-card space-y-2 border p-3">
      <figcaption className="space-y-1">
        <p className="font-medium">
          {result.palette ? "Palette Lock on" : "Palette Lock off"}
        </p>
        {preview.isFetchedAfterMount && preview.isSuccess && (
          <p>
            {result.palette
              ? "Palette Lock verified"
              : "Palette Lock off — colors unchanged"}
          </p>
        )}
        {result.palette && <p>{result.palette.name}</p>}
        <p className="text-caption break-all">
          Result: {result.candidate.imagePath}
        </p>
      </figcaption>
      {!preview.isFetchedAfterMount && <output>Loading result preview…</output>}
      {preview.isFetchedAfterMount && preview.isError && (
        <p role="alert">Saved result preview unavailable.</p>
      )}
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <>
          <ImageViewer
            width={result.candidate.width}
            height={result.candidate.height}
            src={preview.data}
            label="Palette result view"
            canvasLabel="Palette lock result preview"
            identity={result.candidate.resultId}
          />
          {renderApproval?.(result.candidate, preview.data)}
        </>
      )}
    </figure>
  );
}

export function PaletteLock({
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
  const checkboxId = useId();
  const queries = useQueryClient();
  const paletteList = styles.listPalettes.queryOptions({
    input: { projectId },
    networkMode: "always",
    retry: false,
  });
  const palettes = useQuery(paletteList);
  const resultList = editing.listPaletteLockResults.queryOptions({
    input: { projectId },
    networkMode: "always",
    retry: false,
  });
  const results = useQuery(resultList);
  const apply = useMutation(
    editing.applyPaletteLock.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({ queryKey: resultList.queryKey });
      },
    })
  );
  const available =
    palettes.isFetchedAfterMount && palettes.isSuccess ? palettes.data : [];
  const form = useForm({
    defaultValues: { enabled: false, paletteId: "" },
    onSubmit: async ({ value }) => {
      if (
        value.enabled &&
        !available.some((palette) => palette.id === value.paletteId)
      ) {
        return;
      }
      try {
        await apply.mutateAsync({
          projectId,
          resultId: candidate.resultId,
          paletteId: value.enabled ? value.paletteId : null,
        });
      } catch {
        // Keep the selection and show the core error below.
      }
    },
  });
  return (
    <section
      aria-label="Palette and color"
      className="border-workbench-divider space-y-3 border-t pt-3"
    >
      <h3 className="font-medium">Palette &amp; color</h3>
      <p className="text-caption text-workbench-muted-text">
        Apply Palette Lock to a new result. The immutable Source and
        transparency are preserved.
      </p>
      {!palettes.isFetchedAfterMount && (
        <output>Reading palettes for lock…</output>
      )}
      {palettes.isFetchedAfterMount && palettes.isError && (
        <p role="alert">Could not read palettes for lock.</p>
      )}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!apply.isPending) {
            void form.handleSubmit();
          }
        }}
      >
        <form.Field name="enabled">
          {(field) => (
            <Field orientation="horizontal">
              <Checkbox
                id={checkboxId}
                checked={field.state.value}
                disabled={apply.isPending}
                onCheckedChange={(value) => {
                  apply.reset();
                  field.handleChange(value);
                }}
              />
              <FieldLabel htmlFor={checkboxId}>Palette Lock</FieldLabel>
            </Field>
          )}
        </form.Field>
        <form.Field name="paletteId">
          {(field) => {
            const selected = available.find(
              (palette) => palette.id === field.state.value
            );
            return (
              <Field>
                <FieldLabel htmlFor={selectId}>Palette for lock</FieldLabel>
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
                    label="Lock palette colors"
                  />
                )}
              </Field>
            );
          }}
        </form.Field>
        <form.Subscribe selector={(state) => state.values}>
          {(value) => (
            <Button
              type="submit"
              disabled={
                apply.isPending ||
                (value.enabled &&
                  !available.some((palette) => palette.id === value.paletteId))
              }
            >
              {apply.isPending
                ? "Applying palette settings…"
                : "Apply palette settings"}
            </Button>
          )}
        </form.Subscribe>
      </form>
      {apply.isError && (
        <p role="alert">
          {message(apply.error, "Could not apply palette settings.")}
        </p>
      )}
      {apply.isSuccess && <output>Palette settings saved.</output>}
      {results.isFetchedAfterMount && results.isError && (
        <p role="alert">
          {message(results.error, "Could not read palette lock results.")}
        </p>
      )}
      {results.isFetchedAfterMount &&
        results.isSuccess &&
        results.data
          .filter((result) => result.inputResultId === candidate.resultId)
          .map((result) => (
            <SavedResult
              editing={editing}
              projectId={projectId}
              result={result}
              renderApproval={renderApproval}
              key={result.candidate.resultId}
            />
          ))}
    </section>
  );
}
