import type {
  ApplyBackgroundInput,
  BackgroundResult,
  BackgroundInspectionResult,
  Candidate,
} from "@gameartcraft/contracts";
import {
  applyBackgroundInputSchema,
  backgroundErrorSchema,
  backgroundErrors,
} from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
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
import type { UseQueryResult } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useId } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { AlphaThreshold } from "./alpha-threshold";

type Editing = Pick<
  CoreQueryUtils["editing"],
  | "inspectBackground"
  | "applyBackground"
  | "listBackgroundResults"
  | "backgroundPreview"
  | "previewAlphaThreshold"
  | "applyAlphaThreshold"
>;
type RenderResult = (
  candidate: Candidate,
  png: string,
  result: BackgroundResult
) => ReactNode;

function message(error: unknown) {
  const code = backgroundErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success
    ? backgroundErrors[code.data].message
    : "Background result unavailable.";
}

function SavedBackground({
  editing,
  projectId,
  result,
  renderResult,
  focused = false,
  onSaved,
}: {
  editing: Editing;
  projectId: string;
  result: BackgroundResult;
  renderResult?: RenderResult;
  focused?: boolean;
  onSaved?: (resultId: string) => void;
}) {
  const preview = useQuery(
    editing.backgroundPreview.queryOptions({
      input: { projectId, resultId: result.candidate.resultId },
      retry: false,
      networkMode: "always",
    })
  );
  const title =
    result.settings.threshold === undefined
      ? "Background result · Candidate"
      : `Alpha threshold ${result.settings.threshold} · Candidate`;
  return (
    <figure
      aria-label={title}
      className="border-workbench-divider rounded-card space-y-2 border p-3"
    >
      <figcaption>
        <p className="font-medium">{title}</p>
        <p>
          {result.candidate.width} × {result.candidate.height} px ·{" "}
          {result.alpha.hasTransparency
            ? "Transparency present"
            : "Opaque result"}
        </p>
        <p>Pre-threshold PNG preserved</p>
        <p className="text-caption">
          {result.settings.profile === "preserveGradients"
            ? "Gradated alpha preserved"
            : "Single-object preparation"}
        </p>
        {result.settings.threshold === undefined &&
          !result.alpha.hasPartialAlpha && (
            <p className="text-caption text-workbench-muted-text">
              No partial alpha in this prepared PNG. A threshold cannot recreate
              details missing from the source.
            </p>
          )}
      </figcaption>
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <>
          <PreviewWell
            src={preview.data}
            alt="Background result preview"
            pixelated={
              result.candidate.width <= 128 && result.candidate.height <= 128
            }
            showTransparency
          />
          {result.settings.profile === "singleObject" ? (
            <AlphaThreshold
              editing={editing}
              projectId={projectId}
              resultId={result.candidate.resultId}
              initialThreshold={result.settings.threshold}
              initialZoom={focused ? 4 : 1}
              onSaved={onSaved}
            />
          ) : (
            <p>Binary threshold unavailable for Preserve gradients.</p>
          )}
          {renderResult?.(result.candidate, preview.data, result)}
        </>
      )}
      {preview.isError && <p role="alert">{message(preview.error)}</p>}
      {!preview.isError &&
        !(preview.isFetchedAfterMount && preview.isSuccess) && (
          <output>Loading background result…</output>
        )}
    </figure>
  );
}

type Alpha = BackgroundResult["alpha"];
function alphaLabel(alpha: Alpha) {
  if (alpha.hasPartialAlpha) {
    return "Native alpha — partial transparency present.";
  }
  if (alpha.hasTransparency) {
    return "Native alpha — transparency present.";
  }
  return "Opaque pixels — no native transparency.";
}

function AlphaStatus({ alpha, error }: { alpha?: Alpha; error: unknown }) {
  if (error !== null && error !== undefined) {
    return <p role="alert">{message(error)}</p>;
  }
  if (alpha === undefined) {
    return <output>Inspecting decoded alpha…</output>;
  }
  return (
    <>
      <p>{alphaLabel(alpha)}</p>
      {!alpha.hasVisiblePixels && (
        <p role="alert">No visible content — manual review required.</p>
      )}
    </>
  );
}

interface Draft {
  profile: ApplyBackgroundInput["profile"];
  color: string;
  tolerance: string;
}

function ChromaFields({
  visible,
  id,
  color,
  tolerance,
  ready,
  canKey,
  onColor,
  onTolerance,
}: {
  visible: boolean;
  id: string;
  color: string;
  tolerance: string;
  ready: boolean;
  canKey: boolean;
  onColor: (value: string) => void;
  onTolerance: (value: string) => void;
}) {
  if (!visible) {
    return null;
  }
  return (
    <fieldset className="space-y-2">
      <legend className="font-medium">Chroma-key</legend>
      <p className="text-caption text-workbench-muted-text">
        For an uneven solid-color background, choose its color and a small
        tolerance.
      </p>
      <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,8rem)]">
        <Field>
          <FieldLabel htmlFor={`${id}-color`}>
            Background color (hex)
          </FieldLabel>
          <div className="flex min-w-0 items-center gap-2">
            <Input
              type="color"
              aria-label="Choose background color"
              className="w-12 shrink-0 p-1"
              value={/^#[0-9a-f]{6}$/iu.test(color) ? color : "#000000"}
              disabled={!ready}
              onChange={(event) => {
                onColor(event.target.value);
              }}
            />
            <Input
              id={`${id}-color`}
              className="min-w-0"
              value={color}
              disabled={!ready}
              onChange={(event) => {
                onColor(event.target.value);
              }}
            />
          </div>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-tolerance`}>
            Color tolerance (0–255)
          </FieldLabel>
          <Input
            id={`${id}-tolerance`}
            type="number"
            min={0}
            max={255}
            step={1}
            value={tolerance}
            disabled={!ready}
            onChange={(event) => {
              onTolerance(event.target.value);
            }}
          />
        </Field>
      </div>
      <Button type="submit" disabled={!canKey}>
        Apply Chroma-key
      </Button>
    </fieldset>
  );
}

function backgroundDescendants(
  results: BackgroundResult[],
  candidateId: string
) {
  // Show durable threshold descendants alongside their background parent.
  // The set is derived from the immutable result list, never independent state.
  const children = new Map<string, string[]>();
  for (const result of results) {
    const parent = result.settings.inputResultId;
    const siblings = children.get(parent) ?? [];
    siblings.push(result.candidate.resultId);
    children.set(parent, siblings);
  }
  const reachable = new Set([candidateId]);
  const pending = [candidateId];
  for (const parent of pending) {
    for (const child of children.get(parent) ?? []) {
      if (!reachable.has(child)) {
        reachable.add(child);
        pending.push(child);
      }
    }
  }
  return results.filter(
    (result) =>
      result.candidate.resultId !== candidateId &&
      reachable.has(result.candidate.resultId)
  );
}

function resultLabel(result: BackgroundResult) {
  return result.settings.threshold === undefined
    ? "Background result"
    : `Alpha threshold ${result.settings.threshold}`;
}

function ResultSelection({
  results,
  selected,
  revision,
  onSelect,
}: {
  results: BackgroundResult[];
  selected: BackgroundResult | undefined;
  revision: boolean;
  onSelect: (resultId: string | null) => void;
}) {
  const id = useId();
  if (results.length < (revision ? 1 : 2)) {
    return null;
  }
  return (
    <Field>
      <FieldLabel htmlFor={id}>Saved background results</FieldLabel>
      <NativeSelect
        id={id}
        value={selected?.candidate.resultId ?? ""}
        onChange={(event) => {
          onSelect(event.target.value || null);
        }}
      >
        {revision && (
          <NativeSelectOption value="">Current Revision</NativeSelectOption>
        )}
        {results.map((result) => (
          <NativeSelectOption
            key={result.candidate.resultId}
            value={result.candidate.resultId}
          >
            {resultLabel(result)} · {result.candidate.resultId.slice(0, 8)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}

function BackgroundForm({
  input,
  alpha,
  preserveGradients,
  pending,
  onApply,
}: {
  input: Pick<ApplyBackgroundInput, "projectId" | "resultId">;
  alpha: Alpha;
  preserveGradients: boolean;
  pending: boolean;
  onApply: (input: ApplyBackgroundInput) => void;
}) {
  const id = useId();
  const parseKey = (draft: Draft) => {
    const hex = /^#[0-9a-f]{6}$/iu.test(draft.color)
      ? draft.color.slice(1)
      : "";
    return applyBackgroundInputSchema.safeParse({
      ...input,
      profile: draft.profile,
      method: {
        chromaKey: {
          color: [0, 2, 4].map((offset) =>
            Number.parseInt(hex.slice(offset, offset + 2), 16)
          ),
          tolerance:
            draft.tolerance.trim() === ""
              ? Number.NaN
              : Number(draft.tolerance),
        },
      },
    });
  };
  const defaults: Draft = {
    profile:
      preserveGradients || alpha.hasTransparency
        ? "preserveGradients"
        : "singleObject",
    color: "#00ff00",
    tolerance: "0",
  };
  const form = useForm({
    defaultValues: defaults,
    onSubmit: ({ value }) => {
      const key = parseKey(value);
      if (key.success && !pending) {
        onApply(key.data);
      }
    },
  });
  const draft = useSelector(form.store, (state) => state.values);
  const ready = alpha.hasVisiblePixels && !pending;
  const canRemove =
    ready && (draft.profile === "singleObject" || alpha.hasTransparency);
  const showKey = !alpha.hasTransparency && draft.profile === "singleObject";
  const canKey = ready && showKey && parseKey(draft).success;
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (canKey) {
          void form.handleSubmit();
        }
      }}
    >
      <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <Field>
          <FieldLabel htmlFor={`${id}-profile`}>Alpha profile</FieldLabel>
          <NativeSelect
            id={`${id}-profile`}
            value={draft.profile}
            disabled={!ready || preserveGradients}
            onChange={(event) => {
              form.setFieldValue(
                "profile",
                event.target.value === "preserveGradients"
                  ? "preserveGradients"
                  : "singleObject"
              );
            }}
          >
            <NativeSelectOption value="singleObject">
              Single object
            </NativeSelectOption>
            <NativeSelectOption value="preserveGradients">
              Preserve gradients (HD / VFX)
            </NativeSelectOption>
          </NativeSelect>
        </Field>
        <Button
          type="button"
          disabled={!canRemove}
          onClick={() => {
            onApply({ ...input, method: "auto", profile: draft.profile });
          }}
        >
          Remove Background
        </Button>
      </div>
      {draft.profile === "preserveGradients" && !alpha.hasTransparency && (
        <p>
          Opaque soft-edge artwork needs manual review. Local keying cannot
          recover native alpha.
        </p>
      )}
      <ChromaFields
        visible={showKey}
        id={id}
        color={draft.color}
        tolerance={draft.tolerance}
        ready={ready}
        canKey={canKey}
        onColor={(value) => {
          form.setFieldValue("color", value);
        }}
        onTolerance={(value) => {
          form.setFieldValue("tolerance", value);
        }}
      />
    </form>
  );
}

function BackgroundInputPreview({
  preview,
}: {
  preview: UseQueryResult<string>;
}) {
  if (preview.isError) {
    return <p role="alert">Background input preview unavailable.</p>;
  }
  return preview.isFetchedAfterMount && preview.isSuccess ? (
    <PreviewWell
      src={preview.data}
      alt="Background input preview"
      showTransparency
    />
  ) : null;
}

function BackgroundPreparation({
  alpha,
  collapsed,
  input,
  preserveGradients,
  pending,
  onApply,
}: {
  alpha: Extract<BackgroundInspectionResult, { Ok: unknown }>["Ok"] | undefined;
  collapsed: boolean;
  input: Pick<ApplyBackgroundInput, "projectId" | "resultId">;
  preserveGradients: boolean;
  pending: boolean;
  onApply: (input: ApplyBackgroundInput) => void;
}) {
  if (alpha === undefined) {
    return null;
  }
  if (alpha.backgroundPrepared === true) {
    return <p>Background already prepared. Pre-threshold PNG retained.</p>;
  }
  const form = (
    <BackgroundForm
      key={`background-${input.resultId}`}
      input={input}
      alpha={alpha}
      preserveGradients={preserveGradients}
      pending={pending}
      onApply={onApply}
    />
  );
  return collapsed ? (
    <details className="border-workbench-divider rounded-card space-y-2 border p-2">
      <summary className="cursor-pointer">
        Background preparation settings
      </summary>
      {form}
    </details>
  ) : (
    form
  );
}

function SavedBackgroundViews({
  results,
  selected,
  error,
  focused,
  editing,
  projectId,
  renderResult,
  onSelect,
}: {
  results: BackgroundResult[];
  selected: BackgroundResult | undefined;
  error: unknown;
  focused: boolean;
  editing: Editing;
  projectId: string;
  renderResult?: RenderResult;
  onSelect: (resultId: string) => void;
}) {
  if (error !== null && error !== undefined) {
    return <p role="alert">{message(error)}</p>;
  }
  const visible = focused
    ? results.filter((result) => result === selected)
    : results;
  return visible.map((result) => (
    <SavedBackground
      key={result.candidate.resultId}
      editing={editing}
      projectId={projectId}
      result={result}
      renderResult={renderResult}
      focused={focused}
      onSaved={focused ? onSelect : undefined}
    />
  ));
}

function freshData<T>(query: UseQueryResult<T>) {
  return query.isFetchedAfterMount && query.isSuccess ? query.data : undefined;
}

export function BackgroundRemoval({
  editing,
  projectId,
  candidate,
  preserveGradients = false,
  revision = false,
  focused = false,
  renderResult,
}: {
  editing: Editing;
  projectId: string;
  candidate: Candidate;
  preserveGradients?: boolean;
  revision?: boolean;
  focused?: boolean;
  renderResult?: RenderResult;
}) {
  const queries = useQueryClient();
  const selection = useCreateStore<{ resultId: string | null }>({
    resultId: null,
  });
  const selectedId = useSelector(selection, (state) => state.resultId);
  const select = (resultId: string | null) => {
    selection.setState(() => ({ resultId }));
  };
  const input = { projectId, resultId: candidate.resultId };
  const inspection = useQuery(
    editing.inspectBackground.queryOptions({
      input,
      networkMode: "always",
      retry: false,
    })
  );
  const original = useQuery(
    editing.backgroundPreview.queryOptions({
      input,
      enabled: !focused,
      networkMode: "always",
      retry: false,
    })
  );
  const listOptions = editing.listBackgroundResults.queryOptions({
    input: { projectId },
    networkMode: "always",
    retry: false,
  });
  const list = useQuery(listOptions);
  const apply = useMutation(
    editing.applyBackground.mutationOptions({
      networkMode: "always",
      retry: false,
      onSuccess: async (result) => {
        await queries.invalidateQueries({ queryKey: listOptions.queryKey });
        if (focused) {
          select(result.candidate.resultId);
        }
      },
    })
  );
  const alpha = freshData(inspection);
  const results = backgroundDescendants(
    freshData(list) ?? [],
    candidate.resultId
  );
  const selected =
    results.find((result) => result.candidate.resultId === selectedId) ??
    (revision ? undefined : results[0]);
  return (
    <section
      aria-label="Background and alpha"
      className="border-workbench-divider space-y-3 border-t pt-3"
    >
      <div className="flex items-center gap-2">
        <h3 className="font-medium">Background & alpha</h3>
        <Badge>Local</Badge>
      </div>
      <AlphaStatus alpha={alpha} error={inspection.error} />
      {!focused && <BackgroundInputPreview preview={original} />}
      <BackgroundPreparation
        alpha={alpha}
        collapsed={focused && selected !== undefined}
        input={input}
        preserveGradients={preserveGradients}
        pending={apply.isPending}
        onApply={(value) => {
          apply.mutate(value);
        }}
      />
      {apply.isPending && <output>Preparing background locally…</output>}
      {apply.isError && <p role="alert">{message(apply.error)}</p>}
      {focused && (
        <ResultSelection
          results={results}
          selected={selected}
          revision={revision}
          onSelect={select}
        />
      )}
      {revision &&
        !preserveGradients &&
        alpha !== undefined &&
        (!focused || !selected) && (
          <AlphaThreshold
            key={`threshold-${candidate.resultId}`}
            editing={editing}
            projectId={projectId}
            resultId={candidate.resultId}
            revision
            initialThreshold={alpha.threshold}
            initialZoom={focused ? 4 : 1}
            onSaved={focused ? select : undefined}
          />
        )}
      <SavedBackgroundViews
        results={results}
        selected={selected}
        error={list.error}
        focused={focused}
        editing={editing}
        projectId={projectId}
        renderResult={renderResult}
        onSelect={select}
      />
    </section>
  );
}
