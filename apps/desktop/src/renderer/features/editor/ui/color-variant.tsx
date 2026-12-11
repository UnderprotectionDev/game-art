import type {
  Candidate,
  ColorVariantInput,
  ColorVariantPreviewResult,
  SaveColorVariantInput,
} from "@gameartcraft/contracts";
import {
  colorVariantInputSchema,
  colorVariantErrorSchema,
  colorVariantErrors,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Checkbox } from "@gameartcraft/ui/components/checkbox";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import { useId } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { ImageViewer } from "../../image-viewer/ui/image-viewer";

type Editing = Pick<
  CoreQueryUtils["editing"],
  | "previewColorVariant"
  | "applyColorVariant"
  | "listColorVariants"
  | "colorVariantPreview"
>;
interface Props {
  editing: Editing;
  projectId: string;
  candidate: Candidate;
  renderApproval: (candidate: Candidate, png: string) => ReactNode;
  approvedCandidateIds?: ReadonlySet<string>;
}
interface Draft {
  mappings: { id: number; source: string; target: string }[];
  useMask: boolean;
  mask: { x: string; y: string; width: string; height: string };
  useMaterial: boolean;
  materialId: string;
  seed: string;
}

function rgb(hex: string) {
  const match = /^#(?<r>[0-9a-f]{2})(?<g>[0-9a-f]{2})(?<b>[0-9a-f]{2})$/iu.exec(
    hex
  );
  return match?.slice(1).map((channel) => Number.parseInt(channel, 16));
}
function integer(value: string) {
  return /^\d+$/u.test(value) ? Number(value) : Number.NaN;
}
function request(draft: Draft, projectId: string, candidate: Candidate) {
  const mask = draft.useMask
    ? {
        x: integer(draft.mask.x),
        y: integer(draft.mask.y),
        width: integer(draft.mask.width),
        height: integer(draft.mask.height),
      }
    : null;
  if (
    mask &&
    (mask.x + mask.width > candidate.width ||
      mask.y + mask.height > candidate.height)
  ) {
    return null;
  }
  const parsed = colorVariantInputSchema.safeParse({
    projectId,
    resultId: candidate.resultId,
    mappings: draft.mappings.map(({ source, target }) => ({
      source: rgb(source),
      target: rgb(target),
    })),
    mask,
    material: draft.useMaterial
      ? { materialId: draft.materialId, seed: draft.seed }
      : null,
  });
  return parsed.success ? parsed.data : null;
}

function errorMessage(error: unknown, fallback: string) {
  const code = colorVariantErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? colorVariantErrors[code.data].message : fallback;
}

function SavedVariant({
  editing,
  projectId,
  candidate,
  renderApproval,
  approvedCandidateIds,
}: Props) {
  const preview = useQuery(
    editing.colorVariantPreview.queryOptions({
      input: { projectId, resultId: candidate.resultId },
      networkMode: "always",
      retry: false,
    })
  );
  return (
    <figure className="border-workbench-divider rounded-card space-y-2 border p-3">
      <figcaption>
        <p>
          Color Variant ·{" "}
          {approvedCandidateIds?.has(candidate.resultId) === true
            ? "Approved as Revision"
            : "Pending approval"}
        </p>
        <p className="text-caption break-all">Result: {candidate.imagePath}</p>
      </figcaption>
      {!preview.isFetchedAfterMount && (
        <output>Loading saved color variant…</output>
      )}
      {preview.isFetchedAfterMount && preview.isError && (
        <p role="alert">Saved color variant unavailable.</p>
      )}
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <>
          <ImageViewer
            width={candidate.width}
            height={candidate.height}
            src={preview.data}
            label="Saved color variant"
            canvasLabel="Saved color variant preview"
            identity={candidate.resultId}
          />
          {renderApproval(candidate, preview.data)}
        </>
      )}
    </figure>
  );
}

function PreviewStatus({
  valid,
  fetching,
  error,
}: {
  valid: boolean;
  fetching: boolean;
  error: unknown;
}) {
  if (!valid) {
    return (
      <p role="alert">
        Enter unique #RRGGBB source and target pairs, valid mask coordinates and
        (if selected) a canonical Local Seed and material identity.
      </p>
    );
  }
  if (fetching) {
    return <output>Computing color preview…</output>;
  }
  return error === null ? null : (
    <p role="alert">{errorMessage(error, "Color preview unavailable.")}</p>
  );
}

type Preview = Extract<ColorVariantPreviewResult, { Ok: unknown }>["Ok"];
function VariantPreview({
  data,
  identity,
}: {
  data: Preview | undefined;
  identity: string;
}) {
  if (data === undefined) {
    return null;
  }
  return (
    <div className="space-y-2">
      <output>{data.matchedPixels} matching pixels</output>
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        <ImageViewer
          width={data.width}
          height={data.height}
          src={data.matchesPng}
          label="Matching pixels · magenta on grayscale"
          canvasLabel="Matching color overlay"
          identity={identity}
        />
        <ImageViewer
          width={data.width}
          height={data.height}
          src={data.png}
          label="Variant preview"
          canvasLabel="Color variant preview"
          identity={identity}
        />
      </div>
    </div>
  );
}

function VariantActions({
  valid,
  fetching,
  error,
  stale,
  data,
  identity,
  pending,
  onRefresh,
}: {
  valid: boolean;
  fetching: boolean;
  error: unknown;
  stale: boolean;
  data: Preview | undefined;
  identity: string;
  pending: boolean;
  onRefresh: () => void;
}) {
  return (
    <>
      <PreviewStatus valid={valid} fetching={fetching} error={error} />
      <VariantPreview data={data} identity={identity} />
      {valid && (error !== null || stale) && (
        <Button
          type="button"
          variant="secondary"
          disabled={fetching || pending}
          onClick={onRefresh}
        >
          Preview again
        </Button>
      )}
      <Button type="submit" disabled={data === undefined || pending}>
        {pending ? "Saving color variant…" : "Apply color variant"}
      </Button>
    </>
  );
}

/** Saved results of one input; they stay approvable when it is read-only. */
export function SavedVariants(props: Props) {
  const { editing, projectId, candidate } = props;
  const list = useQuery(
    editing.listColorVariants.queryOptions({
      input: { projectId, resultId: candidate.resultId },
      networkMode: "always",
      retry: false,
    })
  );
  if (!list.isFetchedAfterMount) {
    return null;
  }
  if (list.isError) {
    return (
      <p role="alert">
        {errorMessage(list.error, "Saved color variants unavailable.")}
      </p>
    );
  }
  return list.data?.map((saved) => (
    <SavedVariant key={saved.resultId} {...props} candidate={saved} />
  ));
}

export function ColorVariant(props: Props) {
  const { editing, projectId, candidate } = props;
  const id = useId();
  const cache = useQueryClient();
  const identity = { projectId, resultId: candidate.resultId };
  const apply = useMutation(
    editing.applyColorVariant.mutationOptions({
      networkMode: "always",
      retry: false,
      onSuccess: async () => {
        await cache.invalidateQueries({
          queryKey: editing.listColorVariants.queryKey({ input: identity }),
        });
      },
    })
  );
  const defaultValues: Draft = {
    mappings: [{ id: 0, source: "", target: "" }],
    useMask: false,
    mask: {
      x: "0",
      y: "0",
      width: String(candidate.width),
      height: String(candidate.height),
    },
    useMaterial: false,
    materialId: "material",
    seed: "0",
  };
  const onSubmitMeta: { reviewed?: SaveColorVariantInput } = {};
  const form = useForm({
    defaultValues,
    onSubmitMeta,
    onSubmit: async ({ meta }) => {
      if (meta.reviewed) {
        try {
          await apply.mutateAsync(meta.reviewed);
        } catch {
          // Mutation owns the error; keep the draft for correction or retry.
        }
      }
    },
  });
  const draft = useSelector(form.store, (state) => state.values);
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const pending = isSubmitting || apply.isPending;
  const input = request(draft, projectId, candidate);
  const placeholder: ColorVariantInput = {
    ...identity,
    mappings: [{ source: [0, 0, 0], target: [0, 0, 0] }],
    mask: null,
    material: null,
  };
  const previewOptions = editing.previewColorVariant.queryOptions({
    input: input ?? placeholder,
    enabled: input !== null,
    networkMode: "always",
    retry: false,
    refetchOnMount: "always",
    // Returning to a previous draft must refetch even before its cache is GC'd.
    staleTime: 0,
    gcTime: 0,
  });
  const preview = useQuery({
    ...previewOptions,
    queryKey: [...previewOptions.queryKey, id],
  });
  const stale =
    apply.error instanceof ORPCError && apply.error.code === "STALE_PREVIEW";
  const ready =
    input !== null &&
    !stale &&
    preview.isFetchedAfterMount &&
    preview.isSuccess &&
    !preview.isFetching;
  return (
    <section
      aria-label="Color variant"
      className="border-workbench-divider space-y-3 border-t pt-3"
    >
      <h3 className="font-medium">Create color variant · Local</h3>
      <p className="text-caption">
        Map selected source colors to new RGB colors. All matching visible
        pixels are highlighted in magenta on a grayscale context. The input (
        {candidate.width} × {candidate.height} px), transparency and unselected
        colors stay unchanged. No AI request.
      </p>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready && !pending && !form.state.isSubmitting) {
            void form.handleSubmit({
              reviewed: { input, expectedSha256: preview.data.sha256 },
            });
          }
        }}
      >
        <fieldset className="space-y-2" disabled={pending}>
          <legend className="text-label font-medium">Color mapping</legend>
          {draft.mappings.map((mapping, index) => (
            <div key={mapping.id} className="flex flex-wrap items-end gap-2">
              {(["source", "target"] as const).map((role) => {
                const fieldId = [id, mapping.id, role].join("-");
                return (
                  <Field key={role} className="min-w-28 flex-1">
                    <FieldLabel htmlFor={fieldId}>
                      {role === "source" ? "Source" : "Target"} color{" "}
                      {index + 1}
                    </FieldLabel>
                    <Input
                      id={fieldId}
                      value={mapping[role]}
                      placeholder="#RRGGBB"
                      maxLength={7}
                      onChange={(event) => {
                        void form.replaceFieldValue("mappings", index, {
                          ...mapping,
                          [role]: event.target.value,
                        });
                        apply.reset();
                      }}
                    />
                  </Field>
                );
              })}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={draft.mappings.length === 1}
                aria-label={`Remove color mapping ${String(index + 1)}`}
                onClick={() => {
                  void form.removeFieldValue("mappings", index);
                  apply.reset();
                }}
              >
                Remove
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={draft.mappings.length >= 256}
            onClick={() => {
              const nextId =
                Math.max(...draft.mappings.map((mapping) => mapping.id)) + 1;
              form.pushFieldValue("mappings", {
                id: nextId,
                source: "",
                target: "",
              });
              apply.reset();
            }}
          >
            Add color mapping
          </Button>
          <Field orientation="horizontal">
            <Checkbox
              id={`${id}-use-mask`}
              checked={draft.useMask}
              disabled={pending}
              onCheckedChange={(value) => {
                form.setFieldValue("useMask", value);
                apply.reset();
              }}
            />
            <FieldLabel htmlFor={`${id}-use-mask`}>
              Limit to rectangular selection
            </FieldLabel>
          </Field>
          {draft.useMask && (
            <div className="grid grid-cols-2 gap-2">
              {(["x", "y", "width", "height"] as const).map((key) => (
                <Field key={key}>
                  <FieldLabel htmlFor={`${id}-mask-${key}`}>
                    Mask {key}
                  </FieldLabel>
                  <Input
                    id={`${id}-mask-${key}`}
                    type="number"
                    min={key === "width" || key === "height" ? 1 : 0}
                    step={1}
                    value={draft.mask[key]}
                    onChange={(event) => {
                      form.setFieldValue(`mask.${key}`, event.target.value);
                      apply.reset();
                    }}
                  />
                </Field>
              ))}
              <p className="text-caption col-span-2">
                Coordinates in input pixels, from the top-left (0, 0).
              </p>
            </div>
          )}
          <Field orientation="horizontal">
            <Checkbox
              id={`${id}-use-material`}
              checked={draft.useMaterial}
              disabled={pending}
              onCheckedChange={(value) => {
                form.setFieldValue("useMaterial", value);
                apply.reset();
              }}
            />
            <FieldLabel htmlFor={`${id}-use-material`}>
              Material variation
            </FieldLabel>
          </Field>
          {draft.useMaterial && (
            <>
              <Field>
                <FieldLabel htmlFor={`${id}-material`}>
                  Material identity
                </FieldLabel>
                <Input
                  id={`${id}-material`}
                  value={draft.materialId}
                  maxLength={128}
                  onChange={(event) => {
                    form.setFieldValue("materialId", event.target.value);
                    apply.reset();
                  }}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`${id}-seed`}>Local Seed</FieldLabel>
                <Input
                  id={`${id}-seed`}
                  inputMode="numeric"
                  value={draft.seed}
                  onChange={(event) => {
                    form.setFieldValue("seed", event.target.value);
                    apply.reset();
                  }}
                />
              </Field>
              <p className="text-caption">
                0–18446744073709551615, decimal digits without leading zeroes.
                The material identity and Local Seed select a repeatable
                rotation of the target palette. A single mapping has nothing to
                rotate, and different seeds may give the same result; this is
                not an AI seed.
              </p>
            </>
          )}
        </fieldset>
        <VariantActions
          valid={input !== null}
          fetching={preview.isFetching}
          error={preview.isError ? preview.error : null}
          stale={stale}
          data={ready ? preview.data : undefined}
          identity={candidate.resultId}
          pending={pending}
          onRefresh={() => {
            apply.reset();
            void preview.refetch();
          }}
        />
      </form>
      {apply.isError && (
        <p role="alert">
          {errorMessage(apply.error, "Could not save the color variant.")}
        </p>
      )}
      {apply.isSuccess && (
        <output>Color variant saved. Pending separate Asset approval.</output>
      )}
      <SavedVariants {...props} />
    </section>
  );
}
