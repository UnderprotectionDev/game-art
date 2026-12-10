import type {
  ApplyBackgroundInput,
  BackgroundResult,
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
import { useSelector } from "@tanstack/react-store";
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
}: {
  editing: Editing;
  projectId: string;
  result: BackgroundResult;
  renderResult?: RenderResult;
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
      </figcaption>
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <>
          <PreviewWell
            src={preview.data}
            alt="Background result preview"
            showTransparency
          />
          {result.settings.profile === "singleObject" ? (
            <AlphaThreshold
              editing={editing}
              projectId={projectId}
              resultId={result.candidate.resultId}
              initialThreshold={result.settings.threshold}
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
      <Field>
        <FieldLabel htmlFor={`${id}-color`}>Background color (hex)</FieldLabel>
        <Input
          type="color"
          aria-label="Choose background color"
          value={/^#[0-9a-f]{6}$/iu.test(color) ? color : "#000000"}
          disabled={!ready}
          onChange={(event) => {
            onColor(event.target.value);
          }}
        />
        <Input
          id={`${id}-color`}
          value={color}
          disabled={!ready}
          onChange={(event) => {
            onColor(event.target.value);
          }}
        />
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
      <Button type="submit" disabled={!canKey}>
        Apply Chroma-key
      </Button>
    </fieldset>
  );
}

function BackgroundResults({
  results,
  error,
  candidateId,
  projectId,
  editing,
  renderResult,
}: {
  results?: BackgroundResult[];
  error: unknown;
  candidateId: string;
  projectId: string;
  editing: Editing;
  renderResult?: RenderResult;
}) {
  if (error !== null && error !== undefined) {
    return <p role="alert">{message(error)}</p>;
  }
  // Show durable threshold descendants alongside their background parent.
  // The set is derived from the immutable result list, never independent state.
  const children = new Map<string, string[]>();
  for (const result of results ?? []) {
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
  return results
    ?.filter(
      (result) =>
        result.candidate.resultId !== candidateId &&
        reachable.has(result.candidate.resultId)
    )
    .map((result) => (
      <SavedBackground
        key={result.candidate.resultId}
        editing={editing}
        projectId={projectId}
        result={result}
        renderResult={renderResult}
      />
    ));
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

export function BackgroundRemoval({
  editing,
  projectId,
  candidate,
  preserveGradients = false,
  revision = false,
  renderResult,
}: {
  editing: Editing;
  projectId: string;
  candidate: Candidate;
  preserveGradients?: boolean;
  revision?: boolean;
  renderResult?: RenderResult;
}) {
  const queries = useQueryClient();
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
      onSuccess: async () => {
        await queries.invalidateQueries({ queryKey: listOptions.queryKey });
      },
    })
  );
  const alpha =
    inspection.isFetchedAfterMount && inspection.isSuccess
      ? inspection.data
      : undefined;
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
      {original.isError && (
        <p role="alert">Background input preview unavailable.</p>
      )}
      {original.isFetchedAfterMount && original.isSuccess && (
        <PreviewWell
          src={original.data}
          alt="Background input preview"
          showTransparency
        />
      )}
      {alpha !== undefined && alpha.backgroundPrepared !== true && (
        <BackgroundForm
          key={`background-${candidate.resultId}`}
          input={input}
          alpha={alpha}
          preserveGradients={preserveGradients}
          pending={apply.isPending}
          onApply={(value) => {
            apply.mutate(value);
          }}
        />
      )}
      {alpha?.backgroundPrepared === true && (
        <p>Background already prepared. Pre-threshold PNG retained.</p>
      )}
      {revision && !preserveGradients && alpha !== undefined && (
        <AlphaThreshold
          key={`threshold-${candidate.resultId}`}
          editing={editing}
          projectId={projectId}
          resultId={candidate.resultId}
          revision
          initialThreshold={alpha.threshold}
        />
      )}
      {apply.isPending && <output>Preparing background locally…</output>}
      {apply.isError && <p role="alert">{message(apply.error)}</p>}
      <BackgroundResults
        results={
          list.isFetchedAfterMount && list.isSuccess ? list.data : undefined
        }
        error={list.error}
        candidateId={candidate.resultId}
        projectId={projectId}
        editing={editing}
        renderResult={renderResult}
      />
    </section>
  );
}
