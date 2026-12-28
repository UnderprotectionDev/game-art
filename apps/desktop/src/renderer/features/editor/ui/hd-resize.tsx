import {
  applyHdResizeInputSchema,
  hdResizeErrorSchema,
  hdResizeErrors,
  hdResizeFits,
  hdTargetSizeSchema,
} from "@gameartcraft/contracts";
import type { Candidate, HdFit, HdResizeRecipe } from "@gameartcraft/contracts";
import { Toggle } from "@gameartcraft/ui/components/toggle";
import { ToggleGroup } from "@gameartcraft/ui/components/toggle-group";
import { ORPCError } from "@orpc/client";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import {
  hdTargetPresets,
  sameSize,
} from "../../image-viewer/ui/hd-delivery-summary";
import type { HdResizeDraft } from "../store/editor-store";
import { useEditorSave } from "./workspace/editor-current";
import {
  ActionButton,
  InspectorActions,
  InspectorSection,
  Notice,
  Segmented,
  WellField,
} from "./workspace/inspector-kit";

type Size = HdResizeRecipe["targetSize"];
type Profile = HdResizeDraft["profile"];

function deliveryProfile(target: Size, source: Size): Profile {
  if (sameSize(target, source)) {
    return "source";
  }
  if (sameSize(target, hdTargetPresets["2k"])) {
    return "2k";
  }
  return sameSize(target, hdTargetPresets["4k"]) ? "4k" : "custom";
}

function targetFor({ profile, size }: HdResizeDraft) {
  if (profile === "source") {
    return null;
  }
  return profile === "custom"
    ? { width: Number(size.width), height: Number(size.height) }
    : hdTargetPresets[profile];
}

export function useHdResize({
  editing,
  projectId,
  candidate,
  sourceSize,
  initialTarget = sourceSize,
  initialFit = "contain",
  draft: keptDraft,
  onDraftChange,
  onPrepared,
}: {
  editing: Pick<CoreQueryUtils["editing"], "applyHdResize">;
  projectId: string;
  candidate: Candidate;
  sourceSize: Size;
  initialTarget?: Size;
  initialFit?: HdFit;
  draft: HdResizeDraft | undefined;
  onDraftChange: (next: HdResizeDraft | undefined) => void;
  onPrepared?: (candidate: Candidate) => void;
}) {
  const apply = useEditorSave(
    editing.applyHdResize.mutationOptions({
      networkMode: "always",
      retry: false,
    }),
    ({ candidate: result }) => ({ tool: "hd", label: "HD delivery", result }),
    ({ candidate: result }) => onPrepared?.(result)
  );
  const defaults: HdResizeDraft = {
    profile: deliveryProfile(initialTarget, sourceSize),
    size: {
      width: String(initialTarget.width),
      height: String(initialTarget.height),
    },
    fit: initialFit,
  };
  const draft = keptDraft ?? defaults;
  const request = applyHdResizeInputSchema.safeParse({
    projectId,
    resultId: candidate.resultId,
    targetSize: targetFor(draft),
    fit: draft.fit,
  });
  const target = targetFor(draft) ?? sourceSize;
  const valid = request.success && hdTargetSizeSchema.safeParse(target).success;
  const overLimit = valid && !hdResizeFits(candidate, target, draft.fit);
  const errorCode = hdResizeErrorSchema.safeParse(
    apply.error instanceof ORPCError ? apply.error.code : undefined
  );
  const errorMessage =
    errorCode.data === undefined
      ? "Could not prepare HD delivery. Try again."
      : hdResizeErrors[errorCode.data].message;
  return {
    submit: () => {
      if (request.success && valid && !overLimit) {
        apply.mutate(request.data);
      }
    },
    change: (patch: Partial<HdResizeDraft>) => {
      onDraftChange({ ...draft, ...patch });
    },
    reset: () => {
      onDraftChange(undefined);
    },
    draft,
    target,
    sourceSize,
    changed: JSON.stringify(draft) !== JSON.stringify(defaults),
    valid,
    overLimit,
    pending: apply.isPending,
    saving: apply.saving,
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
const fitDetail: Record<HdFit, string> = {
  contain: "Keep the full image",
  cover: "Fill the target, center crop",
};

/** The source frame fitted into the target frame, as percentages. */
function fittedBox(source: Size, target: Size, fit: HdFit) {
  const pick = fit === "contain" ? Math.min : Math.max;
  const scale = pick(
    target.width / source.width,
    target.height / source.height
  );
  return {
    width: `${((source.width * scale) / target.width) * 100}%`,
    height: `${((source.height * scale) / target.height) * 100}%`,
  };
}

function aspectDiffers(source: Size, target: Size) {
  return source.width * target.height !== source.height * target.width;
}

function FitCards({
  value,
  png,
  source,
  target,
  disabled,
  onChange,
}: {
  value: HdFit;
  /** The image the delivery is made from. */
  png: string | undefined;
  source: Size;
  target: Size;
  disabled: boolean;
  onChange: (fit: HdFit) => void;
}) {
  // The target frame's longest side spans the 72 px thumbnail.
  const ratio = Math.max(0.5, Math.min(2, target.width / target.height));
  const frame =
    ratio >= 1
      ? { width: 72, height: Math.round(72 / ratio) }
      : { width: Math.round(72 * ratio), height: 72 };
  return (
    <ToggleGroup
      aria-label="HD fit"
      className="editor-framing"
      value={[value]}
      disabled={disabled}
      onValueChange={(next: unknown[]) => {
        const [chosen] = next;
        if (chosen === "contain" || chosen === "cover") {
          onChange(chosen);
        }
      }}
    >
      {fits.map(([fit, title]) => (
        <Toggle
          key={fit}
          value={fit}
          className="editor-framing-card"
          aria-label={title}
        >
          <span className="editor-framing-thumb" aria-hidden="true">
            <span className="editor-fit-frame" style={frame}>
              <span
                className="editor-fit-image transparency-checker"
                style={fittedBox(source, target, fit)}
              >
                {png !== undefined && <img src={png} alt="" />}
              </span>
            </span>
          </span>
          <b>{title}</b>
          <small>{fitDetail[fit]}</small>
        </Toggle>
      ))}
    </ToggleGroup>
  );
}

export function HdResizeControls({
  resize,
  png,
  locked,
  prepared = false,
  children,
}: {
  resize: ReturnType<typeof useHdResize>;
  png: string | undefined;
  locked: boolean;
  /** The image already is this delivery, so there is nothing to prepare. */
  prepared?: boolean;
  /** Shown after the settings, above the action row. */
  children?: ReactNode;
}) {
  const {
    submit,
    change,
    reset,
    draft,
    target,
    sourceSize,
    changed,
    valid,
    overLimit,
    pending,
    error,
  } = resize;
  const disabled = locked || resize.saving;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled) {
          submit();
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
                change({ size: { ...draft.size, [dimension]: value } });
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
            change({ profile });
          }}
        />
      </InspectorSection>
      <InspectorSection label="FIT">
        {valid && aspectDiffers(sourceSize, target) ? (
          <FitCards
            value={draft.fit}
            png={png}
            source={sourceSize}
            target={target}
            disabled={disabled}
            onChange={(fit) => {
              change({ fit });
            }}
          />
        ) : (
          <Segmented
            label="HD fit"
            value={draft.fit}
            options={fits}
            disabled={disabled}
            onChange={(fit) => {
              change({ fit });
            }}
          />
        )}
        {!valid && (
          <Notice title="Invalid Target Size" tone="danger" role="alert">
            {hdResizeErrors.INVALID_TARGET.message}
          </Notice>
        )}
        {overLimit && (
          <Notice title="Too large to prepare" tone="warning" role="alert">
            {hdResizeErrors.PROCESSING_LIMIT.message}
          </Notice>
        )}
        {error !== undefined && (
          <Notice title="HD delivery unavailable" tone="danger" role="alert">
            {error}
          </Notice>
        )}
      </InspectorSection>
      {children}
      <InspectorActions>
        <ActionButton
          type="button"
          variant="secondary"
          disabled={disabled || !changed}
          onClick={reset}
        >
          Reset
        </ActionButton>
        <ActionButton
          type="submit"
          disabled={disabled || !valid || overLimit || prepared}
        >
          {pending ? "Preparing HD delivery…" : "Prepare HD delivery"}
        </ActionButton>
      </InspectorActions>
    </form>
  );
}
