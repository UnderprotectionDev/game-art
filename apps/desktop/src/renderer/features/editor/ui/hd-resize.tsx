import {
  applyHdResizeInputSchema,
  hdFitSchema,
  hdResizeErrorSchema,
  hdResizeErrors,
} from "@gameartcraft/contracts";
import type { Candidate, HdFit, HdResizeRecipe } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useId } from "react";
import type { ReactNode } from "react";
import { z } from "zod";

import type { CoreQueryUtils } from "../../../ipc/client";
import type { ViewSettings } from "../../image-viewer/canvas/grid-canvas";
import {
  HdDeliverySummary,
  hdTargetPresets,
  sameSize,
  sizeLabel,
} from "../../image-viewer/ui/hd-delivery-summary";
import { ImageViewer } from "../../image-viewer/ui/image-viewer";

type Editing = Pick<
  CoreQueryUtils["editing"],
  "applyHdResize" | "hdResizePreview"
>;
type Approval = (candidate: Candidate, png: string) => ReactNode;
type Size = HdResizeRecipe["targetSize"];

const profileSchema = z.enum(["source", "2k", "4k", "custom"]);
type Profile = z.infer<typeof profileSchema>;

interface Draft {
  profile: Profile;
  size: Size;
  fit: HdFit;
}

function deliveryProfile(target?: Size): Profile {
  if (target === undefined) {
    return "source";
  }
  if (sameSize(target, hdTargetPresets["2k"])) {
    return "2k";
  }
  if (sameSize(target, hdTargetPresets["4k"])) {
    return "4k";
  }
  return "custom";
}

function targetFor({ profile, size }: Draft) {
  if (profile === "source") {
    return null;
  }
  return profile === "custom" ? size : hdTargetPresets[profile];
}

function PreparedDelivery({
  editing,
  projectId,
  candidate,
  settings,
  renderApproval,
}: {
  editing: Editing;
  projectId: string;
  candidate: Candidate;
  settings: HdResizeRecipe;
  renderApproval: Approval;
}) {
  const preview = useQuery(
    editing.hdResizePreview.queryOptions({
      input: { projectId, resultId: candidate.resultId },
      networkMode: "always",
      retry: false,
      staleTime: Number.POSITIVE_INFINITY,
      gcTime: 0,
    })
  );
  const view = useCreateStore<ViewSettings>({ zoom: "fit", status: "loading" });
  const status = useSelector(view, (state) => state.status);
  return (
    <figure aria-label="Prepared HD delivery" className="space-y-2">
      <figcaption className="space-y-1">
        <p>Target Size {sizeLabel(settings.targetSize)}</p>
        <HdDeliverySummary recipe={settings} />
      </figcaption>
      {preview.isFetching && <output>Reading prepared HD preview…</output>}
      {preview.isError && (
        <div className="space-y-1">
          <p role="alert">Could not read the saved HD preview.</p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              void preview.refetch();
            }}
          >
            Retry preview
          </Button>
        </div>
      )}
      {preview.isSuccess && (
        <>
          <ImageViewer
            src={preview.data}
            width={candidate.width}
            height={candidate.height}
            identity={candidate.resultId}
            label="Prepared Candidate"
            canvasLabel="Prepared HD preview"
            viewStore={view}
            smooth
            showTransparency
          />
          {status === "ready" && renderApproval(candidate, preview.data)}
        </>
      )}
    </figure>
  );
}

export function HdResizeControls({
  editing,
  projectId,
  candidate,
  sourceSize,
  initialTarget,
  renderApproval,
}: {
  editing: Editing;
  projectId: string;
  candidate: Candidate;
  sourceSize: Size;
  initialTarget?: Size;
  renderApproval: Approval;
}) {
  const id = useId();
  const apply = useMutation(
    editing.applyHdResize.mutationOptions({
      networkMode: "always",
      retry: false,
    })
  );
  const parse = (draft: Draft) =>
    applyHdResizeInputSchema.safeParse({
      projectId,
      resultId: candidate.resultId,
      targetSize: targetFor(draft),
      fit: draft.fit,
    });
  const defaults: Draft = {
    profile: deliveryProfile(
      initialTarget && sameSize(initialTarget, sourceSize)
        ? undefined
        : initialTarget
    ),
    size: initialTarget ?? hdTargetPresets["2k"],
    fit: "contain",
  };
  const form = useForm({
    defaultValues: defaults,
    onSubmit: ({ value }) => {
      const request = parse(value);
      if (request.success && !apply.isPending) {
        apply.mutate(request.data);
      }
    },
  });
  const draft = useSelector(form.store, (state) => state.values);
  const target = targetFor(draft) ?? sourceSize;
  const valid = parse(draft).success;
  const prepared = apply.data;
  const matchesDraft =
    prepared !== undefined &&
    sameSize(prepared.settings.targetSize, target) &&
    prepared.settings.fit === draft.fit;
  const error = hdResizeErrorSchema.safeParse(
    apply.error instanceof ORPCError ? apply.error.code : undefined
  );
  return (
    <section
      aria-label="HD delivery size"
      className="border-workbench-divider space-y-2 border-t pt-3"
    >
      <p className="text-caption">Source Size {sizeLabel(sourceSize)}</p>
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <Field>
          <FieldLabel htmlFor={`${id}-profile`}>HD Target Size</FieldLabel>
          <NativeSelect
            id={`${id}-profile`}
            value={draft.profile}
            disabled={apply.isPending}
            onChange={(event) => {
              form.setFieldValue(
                "profile",
                profileSchema.parse(event.target.value)
              );
            }}
          >
            <NativeSelectOption value="source">Source size</NativeSelectOption>
            <NativeSelectOption value="2k">
              2K · {sizeLabel(hdTargetPresets["2k"])}
            </NativeSelectOption>
            <NativeSelectOption value="4k">
              4K · {sizeLabel(hdTargetPresets["4k"])}
            </NativeSelectOption>
            <NativeSelectOption value="custom">Custom size</NativeSelectOption>
          </NativeSelect>
        </Field>
        {draft.profile === "custom" && (
          <div className="grid grid-cols-2 gap-2">
            {(["width", "height"] as const).map((dimension) => (
              <Field key={dimension}>
                <FieldLabel htmlFor={`${id}-${dimension}`}>
                  HD Target {dimension}
                </FieldLabel>
                <Input
                  id={`${id}-${dimension}`}
                  type="number"
                  min={1}
                  max={16_384}
                  step={1}
                  value={
                    Number.isNaN(draft.size[dimension])
                      ? ""
                      : draft.size[dimension]
                  }
                  disabled={apply.isPending}
                  onChange={(event) => {
                    form.setFieldValue("size", {
                      ...draft.size,
                      [dimension]: event.target.valueAsNumber,
                    });
                  }}
                />
              </Field>
            ))}
          </div>
        )}
        <Field>
          <FieldLabel htmlFor={`${id}-fit`}>HD fit</FieldLabel>
          <NativeSelect
            id={`${id}-fit`}
            value={draft.fit}
            disabled={apply.isPending || sameSize(target, candidate)}
            onChange={(event) => {
              form.setFieldValue("fit", hdFitSchema.parse(event.target.value));
            }}
          >
            <NativeSelectOption value="contain">
              Contain · transparent padding
            </NativeSelectOption>
            <NativeSelectOption value="cover">
              Cover · center crop
            </NativeSelectOption>
          </NativeSelect>
        </Field>
        {!valid && <p role="alert">{hdResizeErrors.INVALID_TARGET.message}</p>}
        <Button type="submit" disabled={apply.isPending || !valid}>
          Prepare HD delivery
        </Button>
      </form>
      {apply.isPending && <output>Preparing HD delivery locally…</output>}
      {apply.isError && (
        <p role="alert">
          {error.success
            ? hdResizeErrors[error.data].message
            : "Could not prepare HD delivery. Try again."}
        </p>
      )}
      {prepared && !matchesDraft && (
        <output>Prepare again to review the selected HD delivery.</output>
      )}
      {prepared && matchesDraft && (
        <PreparedDelivery
          key={prepared.candidate.resultId}
          editing={editing}
          projectId={projectId}
          {...prepared}
          renderApproval={renderApproval}
        />
      )}
    </section>
  );
}
