import type { ApplyBackgroundInput, Candidate } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import { useCallback, useId, useMemo } from "react";
import type { ReactNode } from "react";

import { pickColorInteraction } from "../../canvas/pick-color";
import { selectTool } from "../../store/editor-store";
import { backgroundErrorMessage } from "./background-errors";
import { useAddStep, useEditorCurrent, useResultImage } from "./editor-current";
import { dims, shortId, useEditorEnv } from "./editor-env";
import { EditorFrame } from "./editor-frame";
import type { StagePane, StageStatus } from "./editor-frame";
import {
  ActionButton,
  Facts,
  Hint,
  InspectorActions,
  InspectorPanel,
  InspectorSection,
  Notice,
  WellField,
} from "./inspector-kit";

const RESULT_UNAVAILABLE = "Background result unavailable.";
const PREVIEW_UNAVAILABLE = "Cutout preview unavailable.";
const HEX = /^#?(?<hex>[0-9a-f]{6})$/iu;

type Rgb = [number, number, number];

interface CutoutDraft {
  color: string;
  tolerance: string;
}

function hexColor(rgb: readonly number[]) {
  return `#${rgb
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

function parseColor(value: string): Rgb | null {
  const hex = HEX.exec(value.trim())?.groups?.hex;
  if (hex === undefined) {
    return null;
  }
  const channel = (at: number) => Number.parseInt(hex.slice(at, at + 2), 16);
  return [channel(0), channel(2), channel(4)];
}

function parseTolerance(value: string) {
  const number = value.trim() === "" ? Number.NaN : Number(value);
  return Number.isInteger(number) && number >= 0 && number <= 255
    ? number
    : null;
}

function methodInput(
  draft: CutoutDraft
): ApplyBackgroundInput["method"] | null {
  const color = parseColor(draft.color);
  const tolerance = parseTolerance(draft.tolerance);
  if (color === null || tolerance === null) {
    return null;
  }
  return { chromaKey: { color, tolerance } };
}

function isAmbiguous(error: unknown) {
  return error instanceof ORPCError && error.code === "AMBIGUOUS_BACKGROUND";
}

function imagePane(
  role: "Before" | "After",
  result: Candidate,
  caption: string[],
  png: ReturnType<typeof useResultImage>,
  hd: boolean
): StagePane {
  if (png.isSuccess) {
    return {
      role,
      caption,
      canvasLabel: `${role} ${caption[0] ?? ""}`.trim(),
      src: png.data,
      width: result.width,
      height: result.height,
      identity: `${role}-${result.resultId}`,
      smooth: hd,
      pixelGrid: !hd,
    };
  }
  return {
    role,
    caption,
    message: png.isError ? "Result preview unavailable." : "Reading image…",
    alert: png.isError,
  };
}

function SampleSection({
  draft,
  disabled,
  onChange,
}: {
  draft: CutoutDraft;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const rgb = parseColor(draft.color);
  const swatch = rgb === null ? "#000000" : hexColor(rgb);
  return (
    <InspectorSection label="SAMPLE" rule="none">
      <div className="editor-cutout-sample" data-invalid={rgb === null}>
        {/* The system color panel includes a screen sampler on macOS. */}
        <input
          id={id}
          type="color"
          className="editor-cutout-swatch"
          value={swatch}
          disabled={disabled}
          onChange={(event) => {
            onChange(event.target.value.toUpperCase());
          }}
        />
        <WellField
          label="Background color (hex)"
          prefix="#"
          inputMode="text"
          value={draft.color.replace(/^#/u, "")}
          invalid={rgb === null}
          disabled={disabled}
          onChange={(value) => {
            onChange(value);
          }}
        />
        <label
          className="editor-cutout-pick"
          htmlFor={id}
          data-disabled={disabled}
        >
          Pick color
        </label>
      </div>
      <Hint tone={rgb === null ? "danger" : undefined}>
        {rgb === null
          ? "Enter a six-digit hex color."
          : "Click the background in Before to sample it."}
      </Hint>
    </InspectorSection>
  );
}

function ToleranceSection({
  draft,
  disabled,
  onChange,
}: {
  draft: CutoutDraft;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const tolerance = parseTolerance(draft.tolerance);
  return (
    <InspectorSection label="TOLERANCE">
      <div className="editor-cutout-tolerance">
        <WellField
          label="Color distance"
          prefix="Color distance"
          inputMode="numeric"
          wide
          value={draft.tolerance}
          invalid={tolerance === null}
          disabled={disabled}
          onChange={onChange}
        />
      </div>
      <Hint tone={tolerance === null ? "danger" : undefined}>
        {tolerance === null
          ? "Enter an integer from 0 to 255."
          : "Inspect the affected regions before applying."}
      </Hint>
    </InspectorSection>
  );
}

function OpenAlpha({ label, primary }: { label: string; primary?: boolean }) {
  const { store } = useEditorEnv();
  return (
    <ActionButton
      variant={primary === true ? "default" : "secondary"}
      onClick={() => {
        store.setState((state) => selectTool(state, "alpha"));
      }}
    >
      {label}
    </ActionButton>
  );
}

function PreparedInspector() {
  return (
    <InspectorPanel
      title="Remove background"
      badge="prepared"
      badgeTone="success"
    >
      <InspectorSection rule="none">
        <Notice tone="success" title="Background already prepared">
          The preserved PNG keeps its alpha. Adjust the cutoff in Alpha.
        </Notice>
      </InspectorSection>
      <InspectorActions>
        <OpenAlpha label="Open Alpha" primary />
      </InspectorActions>
    </InspectorPanel>
  );
}

function presence(value: boolean | undefined, yes: string, no: string) {
  if (value === undefined) {
    return "—";
  }
  return value ? yes : no;
}

function AppliedInspector({ result }: { result: Candidate }) {
  const { editing, projectId } = useEditorEnv();
  const alpha = useQuery(
    editing.inspectBackground.queryOptions({
      input: { projectId, resultId: result.resultId },
      retry: false,
      networkMode: "always",
    })
  );
  const { data } = alpha;
  return (
    <InspectorPanel
      title="Remove background"
      badge="applied"
      badgeTone="success"
    >
      <InspectorSection label="RESULT" rule="none">
        <Facts
          label="Cutout result"
          rows={[
            ["Candidate", shortId("C", result.resultId)],
            ["Size", dims(result)],
            [
              "Transparency",
              presence(data?.hasTransparency, "yes", "no"),
              data?.hasTransparency === true ? "success" : undefined,
            ],
            [
              "Partial alpha",
              presence(data?.hasPartialAlpha, "present", "none"),
              data?.hasPartialAlpha === true ? "warning" : undefined,
            ],
          ]}
        />
        {data?.hasVisiblePixels === false && (
          <Notice tone="danger" title="No visible content" role="alert">
            Every pixel became transparent. Undo and refine the sample.
          </Notice>
        )}
      </InspectorSection>
      <InspectorActions>
        <OpenAlpha label="Adjust alpha" />
      </InspectorActions>
    </InspectorPanel>
  );
}

function draftStatus({
  applying,
  applyError,
  previewError,
  ready,
  valid,
}: {
  applying: boolean;
  applyError: unknown;
  previewError: unknown;
  ready: boolean;
  valid: boolean;
}): StageStatus {
  if (applying) {
    return {
      tone: "data",
      title: "Removing background · local",
      detail: "Saving a new Candidate…",
    };
  }
  if (isAmbiguous(previewError) || isAmbiguous(applyError)) {
    return {
      tone: "warning",
      title: "Background needs manual review",
      detail: "Current image retained",
    };
  }
  if (applyError !== null) {
    return {
      tone: "danger",
      title: "Cutout not saved",
      detail: backgroundErrorMessage(applyError, RESULT_UNAVAILABLE),
    };
  }
  if (previewError !== null) {
    return {
      tone: "danger",
      title: PREVIEW_UNAVAILABLE,
      detail: backgroundErrorMessage(previewError, "Retry the preview."),
    };
  }
  const progress = ready ? "Preview ready" : "Calculating preview…";
  return {
    tone: "data",
    title: "Chroma-key · local · not applied",
    detail: valid ? progress : "Enter a valid sample and color distance",
  };
}

function ResultNotice({
  ambiguous,
  error,
  hasPreview,
}: {
  ambiguous: boolean;
  error: string | undefined;
  hasPreview: boolean;
}) {
  if (ambiguous) {
    return (
      <Notice tone="warning" title="Review background separation" role="alert">
        Check that the sample matches the full border. If content touches the
        border or has separate pieces, use Eraser for manual cleanup.
      </Notice>
    );
  }
  if (error !== undefined) {
    return (
      <Notice tone="danger" title="Cutout unavailable" role="alert">
        {error}
      </Notice>
    );
  }
  return (
    <Notice
      tone="data"
      title={hasPreview ? "Transparent background" : "Cutout preview"}
    >
      Inspect the remaining edges and details before applying.
    </Notice>
  );
}

function useInputLabel(input: Candidate) {
  const env = useEditorEnv();
  return input.resultId === env.input.resultId
    ? env.identity.inputLabel
    : shortId("C", input.resultId);
}

function CutoutFrame({
  input,
  shown,
  opacity,
  afterCaption,
  status,
  inspector,
  onPick,
  preview,
}: {
  onPick?: (hex: string) => void;
  preview?: { png: string; width: number; height: number };
  input: Candidate;
  shown: Candidate;
  opacity: string;
  afterCaption: string[];
  status: StageStatus;
  inspector: ReactNode;
}) {
  const { hd } = useEditorEnv();
  const beforePng = useResultImage(input);
  const afterPng = useResultImage(shown);
  const label = useInputLabel(input);
  const beforeSrc = beforePng.data;
  const pick = useMemo(
    () =>
      beforeSrc === undefined || onPick === undefined
        ? undefined
        : pickColorInteraction(beforeSrc, input, (rgba) => {
            onPick(hexColor(rgba.slice(0, 3)));
          }),
    [beforeSrc, onPick, input]
  );
  const before = imagePane(
    "Before",
    input,
    [label, opacity, dims(input)],
    beforePng,
    hd
  );
  const after =
    preview === undefined
      ? imagePane("After", shown, afterCaption, afterPng, hd)
      : {
          role: "After" as const,
          caption: ["Chroma-key preview", "not applied", dims(preview)],
          canvasLabel: "Cutout preview",
          src: preview.png,
          width: preview.width,
          height: preview.height,
          identity: `cutout-preview-${input.resultId}`,
          pixelGrid: true,
        };
  const trueSize =
    "src" in after
      ? {
          src: after.src,
          width: after.width,
          height: after.height,
          label: `${preview === undefined ? after.caption[0] : "Preview"} · ${dims(after)}`,
          smooth: after.smooth,
        }
      : undefined;
  return (
    <EditorFrame
      tool="cutout"
      status={status}
      before={
        pick !== undefined && "src" in before
          ? { ...before, attachInteraction: pick, interactive: true }
          : before
      }
      after={after}
      dockHint="Local"
      inspector={inspector}
      trueSize={trueSize}
      actions={
        preview === undefined ? undefined : (
          <ActionButton
            disabled
            title="Apply the cutout preview before approval."
          >
            Approve {shortId("C", shown.resultId)}
          </ActionButton>
        )
      }
    />
  );
}

function DraftView({ input, sample }: { input: Candidate; sample: Rgb }) {
  const { editing, projectId } = useEditorEnv();
  const addStep = useAddStep();
  const queries = useQueryClient();
  const form = useForm({
    defaultValues: { color: hexColor(sample), tolerance: "0" },
  });
  const draft = useSelector(form.store, (state) => state.values);
  const method = methodInput(draft);
  const operation =
    method === null
      ? null
      : {
          projectId,
          resultId: input.resultId,
          method,
          profile: "singleObject" as const,
        };
  const preview = useQuery(
    editing.previewBackgroundCutout.queryOptions({
      input: operation ?? skipToken,
      retry: false,
      networkMode: "always",
      gcTime: 0,
    })
  );
  const apply = useMutation(
    editing.applyBackground.mutationOptions({
      networkMode: "always",
      retry: false,
      onSuccess: (saved) => {
        addStep({ tool: "cutout", label: "Cutout", result: saved.candidate });
        void queries.invalidateQueries({
          queryKey: editing.listBackgroundResults.queryOptions({
            input: { projectId },
          }).queryKey,
        });
      },
    })
  );
  const { reset } = apply;
  const pickSample = useCallback(
    (color: string) => {
      form.setFieldValue("color", color);
      reset();
    },
    [form, reset]
  );
  const ambiguous = isAmbiguous(preview.error) || isAmbiguous(apply.error);
  const ready =
    operation !== null &&
    preview.isSuccess &&
    !preview.isFetching &&
    !apply.isPending &&
    !ambiguous;
  const error = apply.error ?? preview.error;
  const retryingPreview = preview.isError && !isAmbiguous(preview.error);
  return (
    <CutoutFrame
      input={input}
      shown={input}
      opacity="opaque"
      onPick={apply.isPending ? undefined : pickSample}
      afterCaption={["Current", "not applied", dims(input)]}
      preview={ambiguous ? undefined : preview.data}
      status={draftStatus({
        applying: apply.isPending,
        applyError: apply.error,
        previewError: preview.error,
        ready,
        valid: operation !== null,
      })}
      inspector={
        <InspectorPanel title="Remove background" badge="local · chroma-key">
          <SampleSection
            draft={draft}
            disabled={apply.isPending}
            onChange={pickSample}
          />
          <ToleranceSection
            draft={draft}
            disabled={apply.isPending}
            onChange={(value) => {
              form.setFieldValue("tolerance", value);
              reset();
            }}
          />
          <InspectorSection label="RESULT">
            <ResultNotice
              ambiguous={ambiguous}
              error={
                error === null
                  ? undefined
                  : backgroundErrorMessage(error, PREVIEW_UNAVAILABLE)
              }
              hasPreview={preview.isSuccess}
            />
          </InspectorSection>
          <InspectorActions>
            <ActionButton
              variant="secondary"
              disabled={apply.isPending}
              onClick={() => {
                form.reset();
                reset();
              }}
            >
              Reset
            </ActionButton>
            {retryingPreview ? (
              <ActionButton
                disabled={preview.isFetching}
                onClick={() => {
                  void preview.refetch();
                }}
              >
                Retry preview
              </ActionButton>
            ) : (
              <ActionButton
                disabled={!ready}
                onClick={() => {
                  if (ready) {
                    apply.mutate(operation);
                  }
                }}
              >
                {apply.isPending ? "Applying…" : "Apply cutout"}
              </ActionButton>
            )}
          </InspectorActions>
        </InspectorPanel>
      }
    />
  );
}

function cutoutAvailability(
  data: { hasTransparency: boolean; hasVisiblePixels: boolean } | undefined,
  error: unknown,
  hd: boolean
): StageStatus {
  if (error !== null) {
    return {
      tone: "danger",
      title: "Could not inspect the background",
      detail: backgroundErrorMessage(error, RESULT_UNAVAILABLE),
    };
  }
  if (data === undefined) {
    return {
      tone: "data",
      title: "Inspecting background…",
      detail: "Reading alpha",
    };
  }
  if (!data.hasVisiblePixels) {
    return {
      tone: "warning",
      title: "No visible pixels",
      detail: "The image is fully transparent.",
    };
  }
  if (data.hasTransparency) {
    return {
      tone: "success",
      title: "Native alpha detected",
      detail: hd
        ? "Gradual transparency is preserved."
        : "Open Alpha to inspect the existing transparency.",
    };
  }
  return {
    tone: "warning",
    title: "Chroma-key unavailable",
    detail:
      "Local chroma-key requires opaque pixel art. Use Eraser for manual cleanup.",
  };
}

function UnavailableCutout({
  input,
  opacity,
  inspection,
}: {
  input: Candidate;
  opacity: string;
  inspection: UseQueryResult<{
    hasTransparency: boolean;
    hasVisiblePixels: boolean;
  }>;
}) {
  const { hd } = useEditorEnv();
  const { data } = inspection;
  const notice = cutoutAvailability(data, inspection.error, hd);
  return (
    <CutoutFrame
      input={input}
      shown={input}
      opacity={opacity}
      afterCaption={["Current", dims(input)]}
      status={notice}
      inspector={
        <InspectorPanel title="Remove background" badge="local">
          <InspectorSection rule="none">
            <Notice
              tone={notice.tone}
              title={notice.title}
              role={inspection.isError ? "alert" : undefined}
            >
              {notice.detail}
            </Notice>
          </InspectorSection>
          {inspection.isError && (
            <InspectorActions>
              <ActionButton
                disabled={inspection.isFetching}
                onClick={() => {
                  void inspection.refetch();
                }}
              >
                Retry inspection
              </ActionButton>
            </InspectorActions>
          )}
          {data?.hasTransparency === true && data.hasVisiblePixels && (
            <InspectorActions>
              <OpenAlpha label="Open Alpha" primary />
            </InspectorActions>
          )}
        </InspectorPanel>
      }
    />
  );
}

export function CutoutTool() {
  const env = useEditorEnv();
  const { result, steps } = useEditorCurrent();
  const last = steps.at(-1);
  const applied = last?.tool === "cutout" ? last.result : null;
  const input = applied === null ? result : (steps.at(-2)?.result ?? env.input);
  const inspection = useQuery(
    env.editing.inspectBackground.queryOptions({
      input: { projectId: env.projectId, resultId: input.resultId },
      retry: false,
      networkMode: "always",
    })
  );
  const decodedOpacity =
    inspection.data?.hasTransparency === true ? "alpha" : "opaque";
  const opacity =
    inspection.data === undefined ? "checking alpha" : decodedOpacity;
  if (applied !== null) {
    return (
      <CutoutFrame
        input={input}
        shown={applied}
        opacity={opacity}
        afterCaption={[
          shortId("C", applied.resultId),
          "transparent",
          dims(applied),
        ]}
        status={{
          tone: "success",
          title: `Cutout applied · ${shortId("C", applied.resultId)}`,
          detail: `${dims(applied)} · new Candidate saved`,
        }}
        inspector={<AppliedInspector result={applied} />}
      />
    );
  }
  if (inspection.data?.backgroundPrepared === true) {
    return (
      <CutoutFrame
        input={input}
        shown={input}
        opacity={opacity}
        afterCaption={["Current", "prepared", dims(input)]}
        status={{
          tone: "success",
          title: "Background prepared · preserved input",
          detail: "Adjust the cutoff in Alpha",
        }}
        inspector={<PreparedInspector />}
      />
    );
  }
  const { data } = inspection;
  if (
    !env.hd &&
    data?.hasVisiblePixels === true &&
    data.sampleColor !== undefined
  ) {
    return <DraftView input={input} sample={data.sampleColor} />;
  }
  return (
    <UnavailableCutout
      input={input}
      opacity={opacity}
      inspection={inspection}
    />
  );
}
