import {
  applyHdResizeInputSchema,
  hdResizeErrorSchema,
  hdResizeErrors,
} from "@gameartcraft/contracts";
import type { Candidate, HdFit, HdResizeRecipe } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";

import type { CoreQueryUtils } from "../../../ipc/client";
import {
  hdTargetPresets,
  sameSize,
} from "../../image-viewer/ui/hd-delivery-summary";
import {
  ActionButton,
  InspectorActions,
  InspectorSection,
  Notice,
  Segmented,
  WellField,
} from "./workspace/inspector-kit";

type Size = HdResizeRecipe["targetSize"];
type Profile = "source" | "2k" | "4k" | "custom";

interface Draft {
  profile: Profile;
  size: { width: string; height: string };
  fit: HdFit;
}

function deliveryProfile(target: Size, source: Size): Profile {
  if (sameSize(target, source)) {
    return "source";
  }
  if (sameSize(target, hdTargetPresets["2k"])) {
    return "2k";
  }
  return sameSize(target, hdTargetPresets["4k"]) ? "4k" : "custom";
}

function targetFor({ profile, size }: Draft) {
  if (profile === "source") {
    return null;
  }
  return profile === "custom"
    ? { width: Number(size.width), height: Number(size.height) }
    : hdTargetPresets[profile];
}

export function useHdResizeForm({
  editing,
  projectId,
  candidate,
  sourceSize,
  initialTarget = sourceSize,
  initialFit = "contain",
  onPrepared,
}: {
  editing: Pick<CoreQueryUtils["editing"], "applyHdResize">;
  projectId: string;
  candidate: Candidate;
  sourceSize: Size;
  initialTarget?: Size;
  initialFit?: HdFit;
  onPrepared: (candidate: Candidate) => void;
}) {
  const apply = useMutation(
    editing.applyHdResize.mutationOptions({
      networkMode: "always",
      retry: false,
      onSuccess: ({ candidate: result }) => {
        onPrepared(result);
      },
    })
  );
  const defaults: Draft = {
    profile: deliveryProfile(initialTarget, sourceSize),
    size: {
      width: String(initialTarget.width),
      height: String(initialTarget.height),
    },
    fit: initialFit,
  };
  const parse = (draft: Draft) =>
    applyHdResizeInputSchema.safeParse({
      projectId,
      resultId: candidate.resultId,
      targetSize: targetFor(draft),
      fit: draft.fit,
    });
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
  const errorCode = hdResizeErrorSchema.safeParse(
    apply.error instanceof ORPCError ? apply.error.code : undefined
  );
  const errorMessage =
    errorCode.data === undefined
      ? "Could not prepare HD delivery. Try again."
      : hdResizeErrors[errorCode.data].message;
  return {
    form,
    draft,
    target: targetFor(draft) ?? sourceSize,
    valid: parse(draft).success,
    pending: apply.isPending,
    error: apply.isError ? errorMessage : undefined,
  };
}

const presets = [
  ["source", "Source"],
  ["2k", "2K"],
  ["4k", "4K"],
  ["custom", "Custom"],
] as const;
const fits = [
  ["contain", "Contain"],
  ["cover", "Cover"],
] as const;

export function HdResizeControls({
  resize,
  locked,
}: {
  resize: ReturnType<typeof useHdResizeForm>;
  locked: boolean;
}) {
  const { form, draft, target, valid, pending, error } = resize;
  const disabled = locked || pending;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled) {
          void form.handleSubmit();
        }
      }}
    >
      <InspectorSection label="OUTPUT · EXACT W×H" rule="none">
        <div className="editor-hd-wells">
          {(["width", "height"] as const).map((dimension) => (
            <WellField
              key={dimension}
              label={`HD Target ${dimension}`}
              prefix={dimension === "width" ? "W" : "H"}
              value={
                draft.profile === "custom"
                  ? draft.size[dimension]
                  : String(target[dimension])
              }
              inputMode="numeric"
              disabled={disabled || draft.profile !== "custom"}
              onChange={(value) => {
                form.setFieldValue("size", {
                  ...draft.size,
                  [dimension]: value,
                });
              }}
            />
          ))}
        </div>
        <Segmented
          label="HD Target Size"
          value={draft.profile}
          options={presets}
          disabled={disabled}
          onChange={(profile) => {
            form.setFieldValue("profile", profile);
          }}
        />
      </InspectorSection>
      <InspectorSection label="FIT">
        <Segmented
          label="HD fit"
          value={draft.fit}
          options={fits}
          disabled={disabled}
          onChange={(fit) => {
            form.setFieldValue("fit", fit);
          }}
        />
        {!valid && (
          <Notice title="Invalid Target Size" tone="danger" role="alert">
            {hdResizeErrors.INVALID_TARGET.message}
          </Notice>
        )}
        {error !== undefined && (
          <Notice title="HD delivery unavailable" tone="danger" role="alert">
            {error}
          </Notice>
        )}
      </InspectorSection>
      <InspectorActions>
        <ActionButton type="submit" disabled={disabled || !valid}>
          {pending ? "Preparing HD delivery…" : "Prepare HD delivery"}
        </ActionButton>
      </InspectorActions>
    </form>
  );
}
