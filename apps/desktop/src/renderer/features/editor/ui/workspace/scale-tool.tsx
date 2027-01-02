import {
  integerScaleErrors,
  integerScaleErrorSchema,
} from "@gameartcraft/contracts";
import type {
  Candidate,
  LibraryRecord,
  ScaleRemovalPreviewResult,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";

import { adoptEditorStep, prepareInGrid } from "../../store/editor-store";
import type { EditorState } from "../../store/editor-store";
import { useReportUnapplied } from "./draft-guard";
import {
  didSave,
  editorSaveFilter,
  useEditorSave,
  useEditorCurrent,
  useResultImage,
} from "./editor-current";
import { dims, useEditorEnv, useResultLabel } from "./editor-env";
import { EditorFrame } from "./editor-frame";
import type { StagePane, StageStatus, TrueSizeImage } from "./editor-frame";
import {
  ActionButton,
  Facts,
  Hint,
  InspectorActions,
  InspectorPanel,
  InspectorSection,
  Notice,
} from "./inspector-kit";
import { scaledEarlier } from "./scaled-earlier";
import { useToolSettings } from "./tool-settings";

import "./eraser-scale.css";

/** Limits of the applyIntegerScale contract: input ≤ 128 px per side and the
 * output ≤ 16,384 px per side. The UI caps the factor at 16. */
const MAX_INPUT = 128;
const MAX_OUTPUT = 16_384;
const MAX_FACTOR = 16;

interface Size {
  width: number;
  height: number;
}

function message(error: unknown) {
  const code = integerScaleErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success
    ? integerScaleErrors[code.data].message
    : "Could not scale the Candidate. Try again.";
}

function BlockIllustration({ factor }: { factor: number }) {
  // Above 8× a block stops being countable at inspector size.
  const shown = Math.min(factor, 8);
  return (
    <div className="editor-scale-illustration" aria-hidden="true">
      <span className="editor-scale-pixel" />
      <span
        className="editor-scale-block"
        style={{ gridTemplateColumns: `repeat(${shown}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: shown * shown }, (_, index) => (
          <span key={index} />
        ))}
      </span>
    </div>
  );
}

function FactorStepper({
  factor,
  min,
  max,
  disabled,
  onChange,
}: {
  factor: number;
  min: number;
  max: number;
  disabled: boolean;
  onChange: (factor: number) => void;
}) {
  return (
    <fieldset className="editor-scale-stepper" aria-label="Scale factor">
      <Button
        size="icon"
        variant="secondary"
        className="editor-scale-step"
        aria-label="Decrease factor"
        disabled={disabled || factor <= min}
        onClick={() => {
          onChange(factor - 1);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14" />
        </svg>
      </Button>
      <span className="editor-scale-factor">
        <span>Multiplier</span>
        <output aria-live="polite">{factor}×</output>
      </span>
      <Button
        size="icon"
        variant="secondary"
        className="editor-scale-step"
        aria-label="Increase factor"
        disabled={disabled || factor >= max}
        onClick={() => {
          onChange(factor + 1);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </Button>
    </fieldset>
  );
}

/** Nearest repetition adds no detail, so the input PNG drawn pixelated at the
 * output size is the scaled output exactly. */
function scaleTrueSize(
  src: string | undefined,
  output: Size,
  state: "Current" | "After" | "Preview"
): TrueSizeImage | undefined {
  return src === undefined
    ? undefined
    : {
        label: `${state} · ${dims(output)}`,
        src,
        width: output.width,
        height: output.height,
        enlarged: state !== "Current",
      };
}

interface ScaleBlocker {
  title: string;
  message: string;
  action?: "grid" | "retry" | "unscale";
  /** The size Grid opens on. */
  target?: Size;
}

function scaleBlocker(
  hd: boolean,
  base: Size,
  record: { data?: LibraryRecord; isError: boolean },
  unreadable: boolean
): ScaleBlocker | null {
  if (hd) {
    return {
      title: "Not for HD artwork",
      message: `Integer Scale repeats the pixels of a sprite up to ${MAX_INPUT}×${MAX_INPUT} px.`,
    };
  }
  if (record.data === undefined) {
    return record.isError
      ? {
          title: "Could not check this image",
          message: "Its saved record could not be read.",
          action: "retry",
        }
      : { title: "Checking the image…", message: "This takes a moment." };
  }
  if (unreadable) {
    return {
      title: "Could not read this image",
      message: "Its saved PNG is missing or damaged.",
      action: "retry",
    };
  }
  const scaled = scaledEarlier(record.data);
  if (scaled !== undefined && !record.data.hasScaleInput) {
    return {
      title: `Edited after ${scaled.factor}× scale`,
      message: `Bring it back to ${dims(scaled.size)} with your edits. Then choose any factor.`,
      action: "unscale",
      target: scaled.size,
    };
  }
  if (Math.max(base.width, base.height) > MAX_INPUT) {
    return {
      title: "Make it a sprite first",
      message: `This image is ${dims(base)}. Integer Scale takes up to ${MAX_INPUT}×${MAX_INPUT} px. Set the size in Grid.`,
      action: "grid",
    };
  }
  if (!record.data.hasScaleInput) {
    return {
      title: "Set the pixel grid first",
      message: "Integer Scale needs one image pixel per sprite pixel.",
      action: "grid",
    };
  }
  return null;
}

function scalePanes({
  result,
  base,
  image,
  output,
  factor,
  saved,
  resultLabel,
  baseLabel,
}: {
  result: Candidate;
  base: Candidate;
  image: ReturnType<typeof useResultImage>;
  output: Size;
  /** 1 while the result cannot be scaled. */
  factor: number;
  saved: boolean;
  resultLabel: string;
  baseLabel: string;
}) {
  const caption = saved
    ? [resultLabel, dims(result)]
    : ["Preview", dims(output)];
  if (!image.isSuccess) {
    const after: StagePane = {
      role: "After",
      caption,
      message: image.isError ? "Input preview unavailable." : "Reading image…",
      alert: image.isError,
    };
    return { after };
  }
  const drawn = {
    src: image.data,
    width: base.width,
    height: base.height,
    pixelGrid: true,
  };
  const before: StagePane = {
    ...drawn,
    role: "Before",
    caption: [baseLabel, dims(base)],
    canvasLabel: `${baseLabel} input`,
    identity: `${base.resultId}-input`,
  };
  // Nearest repetition adds no detail, so the input drawn larger is exactly
  // the scaled PNG.
  const after: StagePane = {
    ...drawn,
    role: "After",
    caption,
    tail: [saved ? "saved" : "not applied"],
    zoomFactor: factor,
    canvasLabel: saved
      ? `${resultLabel} saved result`
      : `Preview at ${factor}×`,
    identity: `${base.resultId}-scale-preview`,
  };
  return { before, after };
}

function scaleStatus({
  blocker,
  applying,
  saved,
  factor,
  output,
  resultLabel,
}: {
  blocker: ScaleBlocker | null;
  applying: boolean;
  saved: boolean;
  factor: number;
  output: Size;
  resultLabel: string;
}): StageStatus {
  if (blocker !== null) {
    return {
      tone: blocker.action === undefined ? "muted" : "warning",
      title: blocker.title,
      detail: blocker.message,
    };
  }
  if (applying) {
    return {
      tone: "data",
      title: `Scaling ${factor}×…`,
      detail: "Verifying the saved PNG",
    };
  }
  return saved
    ? {
        tone: "success",
        title: factor === 1 ? "1× · no scale" : `${factor}× · saved`,
        detail: `${resultLabel} · ${dims(output)}`,
      }
    : {
        tone: "data",
        title: `${factor}× · ${dims(output)}`,
        detail: "Preview · not applied",
      };
}

const DEFAULT_FACTOR = 2;

/** Shows the unscaled image at 1×, not at the next factor's preview. It is a
 * step of its own, so Undo always brings back the scale it removed. */
function removeScale(state: EditorState, input: Candidate, base: Candidate) {
  const next = adoptEditorStep(
    state,
    input.resultId,
    state.steps.at(-1)?.result.resultId ?? input.resultId,
    { tool: "scale", label: "Scale removed", result: base }
  );
  return { ...next, settings: { ...next.settings, scale: { factor: 1 } } };
}

function scaleRemoval(scaled: boolean, reachable: boolean) {
  if (!scaled) {
    return null;
  }
  return reachable ? "show" : "grid";
}

function useScaleRemoval(resultId: string, afterRemoval: () => void) {
  const { editing, projectId, editorId } = useEditorEnv();
  // A clean preview saves by itself. Counted as a save from the start, it
  // keeps other tools from drafting on the image it is about to replace.
  const removalPreview = useMutation({
    ...editing.previewScaleRemoval.mutationOptions({ networkMode: "always" }),
    mutationKey: editorSaveFilter(editorId).mutationKey,
  });
  const unscale = useEditorSave(
    editing.removeIntegerScale.mutationOptions({ networkMode: "always" }),
    (candidate) => ({
      tool: "scale",
      label: "Scale removed",
      result: candidate,
    }),
    afterRemoval
  );
  const mixed =
    removalPreview.variables?.resultId === resultId &&
    (removalPreview.data?.mixedPixels ?? 0) > 0
      ? removalPreview.data
      : undefined;
  const saveRemoval = async (preview: RemovalPreview) =>
    await didSave(
      async () =>
        await unscale.mutateAsync({
          projectId,
          resultId,
          expectedSha256: preview.sha256,
        })
    );
  return {
    mixed,
    checking: removalPreview.isPending,
    saving: unscale.isPending,
    error: removalPreview.error ?? unscale.error,
    handleCancel: () => {
      removalPreview.reset();
      unscale.reset();
    },
    saveMixed: async () => mixed !== undefined && (await saveRemoval(mixed)),
    handlePreview: async () => {
      unscale.reset();
      try {
        const preview = await removalPreview.mutateAsync({
          projectId,
          resultId,
        });
        if (preview.mixedPixels === 0) {
          await saveRemoval(preview);
        }
      } catch {
        // The mutation keeps the error for the inspector.
      }
    },
  };
}

function useScale() {
  const env = useEditorEnv();
  const { result, steps } = useEditorCurrent();
  const record = useQuery(
    env.catalog.record.queryOptions({
      input: { projectId: env.projectId, resultId: result.resultId },
      networkMode: "always",
      retry: false,
    })
  );
  const scaleInput = record.data?.scaleInput;
  // Every factor starts from the unscaled image, so factors never multiply.
  const base = scaleInput?.base ?? result;
  const image = useResultImage(base);
  const appliedFactor = scaleInput?.savedFactor;
  const [settings, setSettings] = useToolSettings("scale");
  const initial = appliedFactor ?? DEFAULT_FACTOR;
  // 1 is the unscaled image itself, shown after Remove scale.
  const min = appliedFactor === undefined ? 1 : 2;
  const chosen = settings?.factor ?? initial;
  // That 1 is no choice for a scaled result reached with Undo or Redo.
  const factor = chosen < min ? initial : chosen;
  const saved = factor === appliedFactor;
  const unscaled = factor === 1;
  const readOnly = useSelector(env.store, (state) => state.readOnly);
  const blocker = scaleBlocker(env.hd, base, record, image.isError);
  const apply = useEditorSave(
    env.editing.applyIntegerScale.mutationOptions({ networkMode: "always" }),
    (scaled) => ({
      tool: "scale",
      label: `Scale ${scaled.settings.factor}×`,
      result: scaled.candidate,
    })
  );
  const reversal = useScaleRemoval(result.resultId, () => {
    setSettings({ factor: 1 });
  });
  const locked = readOnly || apply.saving || reversal.checking;
  const canApply = blocker === null && !saved && !unscaled && !locked;
  return {
    result,
    record,
    base,
    image,
    // Under an opened Revision the unscaled image is an earlier Candidate, so
    // a correction cannot continue from it; Grid makes that size again.
    removal: scaleRemoval(
      appliedFactor !== undefined,
      env.identity.kind !== "revision" ||
        steps.some((step) => step.result.resultId === base.resultId)
    ),
    min,
    factor,
    /** The canvas shows the current result, scaled or not. */
    saved: saved || unscaled,
    blocker,
    apply,
    locked,
    canApply,
    changed: blocker === null && factor !== initial && !unscaled,
    reversal,
    handleFactor: (next: number | undefined) => {
      apply.reset();
      setSettings(
        next === undefined || next === initial ? undefined : { factor: next }
      );
    },
    save: async () =>
      canApply &&
      (await didSave(
        async () =>
          await apply.mutateAsync({
            projectId: env.projectId,
            resultId: result.resultId,
            factor,
          })
      )),
  };
}

type Scale = ReturnType<typeof useScale>;
type RemovalPreview = Extract<ScaleRemovalPreviewResult, { Ok: unknown }>["Ok"];

function mixedPixelsMessage(count: number) {
  const pixels =
    count === 1
      ? "1 sprite pixel contains"
      : `${count.toLocaleString()} sprite pixels contain`;
  return `${pixels} mixed colors or alpha. Check the preview before applying.`;
}

function factorHint(factor: number, saved: boolean) {
  if (factor === 1) {
    return "No scale. Choose a factor to enlarge the image.";
  }
  return saved
    ? `${factor}× is applied. Choose another factor to replace it.`
    : `Every pixel becomes an identical ${factor}×${factor} block.`;
}

function FactorSection({ scale }: { scale: Scale }) {
  const { store, input } = useEditorEnv();
  const { factor, base, locked } = scale;
  const max = Math.min(
    MAX_FACTOR,
    Math.floor(MAX_OUTPUT / Math.max(base.width, base.height))
  );
  return (
    <InspectorSection
      label="SCALE FACTOR"
      aside={
        scale.removal === null ? undefined : (
          <Button
            variant="ghost"
            className="editor-section-action"
            disabled={locked}
            onClick={() => {
              store.setState((state) =>
                scale.removal === "grid"
                  ? prepareInGrid(state, base)
                  : removeScale(state, input, base)
              );
            }}
          >
            {scale.removal === "grid"
              ? `Back to ${dims(base)}`
              : "Remove scale"}
          </Button>
        )
      }
    >
      <FactorStepper
        factor={factor}
        min={scale.min}
        max={Math.max(2, max)}
        disabled={locked}
        onChange={scale.handleFactor}
      />
      <Hint>{factorHint(factor, scale.saved)}</Hint>
      <BlockIllustration factor={factor} />
    </InspectorSection>
  );
}

function ScaleActions({ scale }: { scale: Scale }) {
  const { store } = useEditorEnv();
  const { blocker, apply, record } = scale;
  if (scale.reversal.mixed !== undefined) {
    return (
      <>
        <Button
          variant="secondary"
          disabled={scale.locked}
          onClick={scale.reversal.handleCancel}
        >
          Cancel
        </Button>
        <ActionButton
          disabled={scale.locked}
          onClick={() => {
            void scale.reversal.saveMixed();
          }}
        >
          Apply {dims(scale.reversal.mixed)}
        </ActionButton>
      </>
    );
  }
  if (blocker?.action === "unscale" && blocker.target !== undefined) {
    return (
      <ActionButton
        disabled={scale.locked}
        onClick={() => {
          void scale.reversal.handlePreview();
        }}
      >
        {scale.reversal.checking || scale.reversal.saving
          ? "Bringing it back…"
          : `Bring back to ${dims(blocker.target)}`}
      </ActionButton>
    );
  }
  if (blocker?.action === "grid") {
    return (
      <ActionButton
        onClick={() => {
          store.setState((state) => prepareInGrid(state, blocker.target));
        }}
      >
        Open Grid
      </ActionButton>
    );
  }
  if (blocker?.action === "retry") {
    return (
      <ActionButton
        onClick={() => {
          void record.refetch();
          void scale.image.refetch();
        }}
      >
        Try again
      </ActionButton>
    );
  }
  return (
    <>
      <ActionButton
        variant="secondary"
        disabled={!scale.changed || apply.saving}
        onClick={() => {
          scale.handleFactor(undefined);
        }}
      >
        Reset
      </ActionButton>
      <ActionButton
        disabled={!scale.canApply}
        onClick={() => {
          void scale.save();
        }}
      >
        {scale.factor === 1 ? "Apply scale" : `Apply ${scale.factor}×`}
      </ActionButton>
    </>
  );
}

function ScaleControls({ scale }: { scale: Scale }) {
  const { blocker } = scale;
  if (scale.reversal.mixed) {
    return (
      <InspectorSection>
        <Hint>{mixedPixelsMessage(scale.reversal.mixed.mixedPixels)}</Hint>
      </InspectorSection>
    );
  }
  if (blocker === null) {
    return <FactorSection scale={scale} />;
  }
  return (
    <InspectorSection>
      <Notice
        tone={blocker.action === undefined ? "muted" : "warning"}
        title={blocker.title}
      >
        {blocker.message}
      </Notice>
    </InspectorSection>
  );
}

function ScaleInspector({ scale, output }: { scale: Scale; output: Size }) {
  const { apply } = scale;
  return (
    <InspectorPanel title="Integer scale" badge="nearest">
      <InspectorSection label="SIZE" rule="none">
        <Facts
          label="Size"
          rows={[
            ["Input", dims(scale.base)],
            ["Output", dims(output)],
          ]}
        />
      </InspectorSection>
      <ScaleControls scale={scale} />
      <InspectorActions>
        {apply.isError && (
          <Notice tone="danger" title="Scale failed" role="alert">
            {message(apply.error)}
          </Notice>
        )}
        {scale.reversal.error !== null && (
          <Notice tone="danger" title="Couldn’t bring it back" role="alert">
            {message(scale.reversal.error)}
          </Notice>
        )}
        <ScaleActions scale={scale} />
      </InspectorActions>
    </InspectorPanel>
  );
}

function pendingScale(scale: Scale, output: Size) {
  const { mixed } = scale.reversal;
  if (mixed) {
    return {
      kind: "preview" as const,
      label: `scale removal at ${dims(mixed)}`,
      ready: !scale.locked,
      apply: scale.reversal.saveMixed,
    };
  }
  return scale.blocker === null && !scale.saved
    ? {
        kind: "preview" as const,
        label: `a ${scale.factor}× preview at ${dims(output)}`,
        ready: scale.canApply,
        apply: scale.save,
      }
    : undefined;
}

export function ScaleTool() {
  const scale = useScale();
  const {
    result,
    base,
    image,
    blocker,
    factor,
    saved,
    changed,
    apply,
    reversal,
  } = scale;
  const resultLabel = useResultLabel(result);
  const baseLabel = useResultLabel(base);
  const { mixed } = reversal;
  const supported = blocker === null;
  const shownFactor = supported ? factor : 1;
  const output = mixed ?? {
    width: base.width * shownFactor,
    height: base.height * shownFactor,
  };
  const sized = saved ? "After" : "Preview";
  const trueSizeState = supported ? sized : "Current";
  useReportUnapplied("scale", changed || mixed !== undefined);
  const panes = scalePanes({
    result,
    base,
    image,
    output,
    factor: shownFactor,
    saved: saved || !supported,
    resultLabel,
    baseLabel,
  });
  return (
    <EditorFrame
      tool="scale"
      loading={scale.record.isPending || image.isPending}
      pending={pendingScale(scale, output)}
      status={
        mixed
          ? {
              tone: "data",
              title: `Preview · ${dims(mixed)}`,
              detail: "Review the result before applying.",
            }
          : scaleStatus({
              blocker,
              applying: apply.isPending,
              saved,
              factor,
              output,
              resultLabel,
            })
      }
      before={panes.before}
      after={
        mixed
          ? {
              role: "After",
              src: mixed.png,
              width: mixed.width,
              height: mixed.height,
              pixelGrid: true,
              caption: ["Preview", dims(mixed)],
              canvasLabel: "Scale removal preview",
              identity: mixed.sha256,
            }
          : panes.after
      }
      fitTo={output}
      dockHint={supported ? `${factor}×` : undefined}
      inspector={<ScaleInspector scale={scale} output={output} />}
      trueSize={
        mixed
          ? scaleTrueSize(mixed.png, mixed, "Preview")
          : scaleTrueSize(
              image.isError ? undefined : image.data,
              output,
              trueSizeState
            )
      }
    />
  );
}
