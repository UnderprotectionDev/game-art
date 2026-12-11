import type { AlphaThresholdInput } from "@gameartcraft/contracts";
import {
  alphaThresholdInputSchema,
  backgroundErrorSchema,
  backgroundErrors,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useId } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import type { ViewSettings } from "../../image-viewer/canvas/grid-canvas";
import { ImageViewer } from "../../image-viewer/ui/image-viewer";

type Editing = Pick<
  CoreQueryUtils["editing"],
  "previewAlphaThreshold" | "applyAlphaThreshold" | "listBackgroundResults"
>;

const PREVIEW_UNAVAILABLE = "Alpha threshold preview unavailable.";

export function backgroundErrorMessage(error: unknown, fallback: string) {
  const code = backgroundErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? backgroundErrors[code.data].message : fallback;
}

function revisionNotice(error: unknown) {
  if (!(error instanceof ORPCError)) {
    return null;
  }
  if (error.code === "ARTIFACT_UNAVAILABLE") {
    return "No verified pre-threshold PNG for this Revision.";
  }
  if (error.code === "UNSUPPORTED_PROFILE") {
    return "Gradated alpha preserved — binary threshold unavailable.";
  }
  return null;
}

export function AlphaThreshold({
  editing,
  projectId,
  resultId,
  initialThreshold = 128,
  initialZoom = 1,
  revision = false,
  onSaved,
}: Omit<AlphaThresholdInput, "threshold"> & {
  editing: Editing;
  initialThreshold?: number;
  initialZoom?: 1 | 4;
  revision?: boolean;
  onSaved?: (resultId: string) => void;
}) {
  const id = useId();
  const queries = useQueryClient();
  // A new threshold PNG remounts the Canvas, but the user's inspection zoom
  // belongs to this open editor, not to any individual preview PNG.
  const view = useCreateStore<ViewSettings>({
    zoom: initialZoom,
    status: "loading",
  });
  const apply = useMutation(
    editing.applyAlphaThreshold.mutationOptions({
      networkMode: "always",
      retry: false,
      onSuccess: async (result) => {
        await queries.invalidateQueries({
          queryKey: editing.listBackgroundResults.queryOptions({
            input: { projectId },
          }).queryKey,
        });
        onSaved?.(result.candidate.resultId);
      },
    })
  );
  const parse = (threshold: string) =>
    alphaThresholdInputSchema.safeParse({
      projectId,
      resultId,
      threshold: threshold.trim() === "" ? Number.NaN : Number(threshold),
    });
  const form = useForm({
    defaultValues: { threshold: String(initialThreshold) },
    onSubmit: ({ value }) => {
      const input = parse(value.threshold);
      if (input.success && !apply.isPending) {
        apply.mutate(input.data);
      }
    },
  });
  const value = useSelector(form.store, (state) => state.values.threshold);
  const input = parse(value);
  const preview = useQuery(
    editing.previewAlphaThreshold.queryOptions({
      input: input.success
        ? input.data
        : { projectId, resultId, threshold: initialThreshold },
      enabled: input.success,
      retry: false,
      networkMode: "always",
    })
  );
  const ready = input.success && preview.isSuccess && !preview.isFetching;
  // Existing approved Revisions need not have a background ancestor. The
  // core decides from lineage; no renderer traversal or filename guesses.
  const notice = revision ? revisionNotice(preview.error) : null;
  if (notice !== null) {
    return <p>{notice}</p>;
  }
  return (
    <section aria-label="Alpha threshold" className="space-y-2">
      <h4 className="font-medium">Alpha threshold · Local</h4>
      <p>Recomputed from the preserved pre-threshold PNG. No AI request.</p>
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready && !apply.isPending) {
            void form.handleSubmit();
          }
        }}
      >
        <Field>
          <FieldLabel htmlFor={`${id}-slider`}>
            Alpha threshold slider
          </FieldLabel>
          <Input
            id={`${id}-slider`}
            type="range"
            min={0}
            max={255}
            step={1}
            value={input.success ? input.data.threshold : initialThreshold}
            disabled={apply.isPending}
            onChange={(event) => {
              form.setFieldValue("threshold", event.target.value);
              apply.reset();
            }}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-value`}>
            Alpha threshold (0–255)
          </FieldLabel>
          <Input
            id={`${id}-value`}
            type="number"
            min={0}
            max={255}
            step={1}
            value={value}
            disabled={apply.isPending}
            onChange={(event) => {
              form.setFieldValue("threshold", event.target.value);
              apply.reset();
            }}
          />
        </Field>
        {!input.success && <p role="alert">Enter an integer from 0 to 255.</p>}
        {input.success && preview.isFetching && (
          <output>Recomputing threshold…</output>
        )}
        {input.success && preview.isError && (
          <p role="alert">
            {backgroundErrorMessage(preview.error, PREVIEW_UNAVAILABLE)}
          </p>
        )}
        {ready && (
          <>
            <p>
              Target Size {preview.data.width} × {preview.data.height} px
            </p>
            <ImageViewer
              width={preview.data.width}
              height={preview.data.height}
              src={preview.data.png}
              identity={resultId}
              label="Target-size threshold preview"
              canvasLabel="Alpha threshold target preview"
              viewStore={view}
            />
            <p className="text-caption">
              Draft · target inspection uses saved grid settings when available.
              Use grid correction to review target preparation.
            </p>
          </>
        )}
        <Button type="submit" disabled={!ready || apply.isPending}>
          Apply alpha threshold
        </Button>
      </form>
      {apply.isPending && <output>Saving local threshold Candidate…</output>}
      {apply.isError && (
        <p role="alert">
          {backgroundErrorMessage(apply.error, PREVIEW_UNAVAILABLE)}
        </p>
      )}
      {apply.isSuccess && <output>Alpha threshold Candidate saved.</output>}
    </section>
  );
}
