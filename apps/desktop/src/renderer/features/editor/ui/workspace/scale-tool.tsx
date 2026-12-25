import {
  integerScaleErrors,
  integerScaleErrorSchema,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";

import {
  useEditorSave,
  useEditorCurrent,
  useResultImage,
  useSourceImage,
} from "./editor-current";
import { dims, shortId, useEditorEnv } from "./editor-env";
import { EditorFrame } from "./editor-frame";
import type { StagePane, StageStatus, TrueSizeImage } from "./editor-frame";
import {
  ActionButton,
  Facts,
  InspectorActions,
  InspectorPanel,
  InspectorSection,
  Notice,
} from "./inspector-kit";
import { needsGrid, PrepareGrid, prepareGridTitle } from "./prepare-grid";
import { useToolSettings } from "./tool-settings";

import "./eraser-scale.css";

/** Limits of the applyIntegerScale contract: input ≤ 128 px per side and the
 * output ≤ 16,384 px per side. The UI caps the factor at 16. */
const MAX_INPUT = 128;
const MAX_OUTPUT = 16_384;
const MAX_FACTOR = 16;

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
  max,
  disabled,
  onChange,
}: {
  factor: number;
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
        disabled={disabled || factor <= 2}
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

/** Largest output side the True size card shows at 1× and 2×. */
const TRUE_SIZE_OUTPUT = 64;

/** Nearest repetition adds no detail, so the input PNG drawn pixelated at
 * the output size is the scaled output exactly. Larger outputs do not fit
 * the card's 1×/2× wells and keep the input. */
function scaleTrueSize(
  src: string | undefined,
  input: { width: number; height: number },
  output: { width: number; height: number },
  supported: boolean
): TrueSizeImage | undefined {
  const after =
    supported && Math.max(output.width, output.height) <= TRUE_SIZE_OUTPUT;
  const size = after ? output : input;
  return src === undefined
    ? undefined
    : {
        label: `${after ? "After" : "Input"} · ${dims(size)}`,
        src,
        width: size.width,
        height: size.height,
      };
}

function scaleBlocker(
  env: ReturnType<typeof useEditorEnv>,
  current: ReturnType<typeof useEditorCurrent>,
  record: { data?: { hasScaleInput: boolean }; isError: boolean }
) {
  const { result, steps, edited } = current;
  if (env.identity.kind === "revision" && !edited) {
    return {
      detail: "Approved Revision",
      title: "Integer scale unavailable",
      message:
        "Open a grid-prepared Candidate to scale it. Approved Revisions cannot be scaled directly.",
    };
  }
  if (steps.at(-1)?.tool === "scale") {
    return {
      detail: "Already scaled",
      title: "Integer scale unavailable",
      message: "Return to the unscaled Candidate to choose a different factor.",
    };
  }
  if (needsGrid(env.hd, result)) {
    return {
      detail: "Grid preparation required",
      title: prepareGridTitle,
      message: "Scale works on finished pixels. Apply Grid, then scale.",
      openGrid: true,
    };
  }
  if (env.hd || Math.max(result.width, result.height) > MAX_INPUT) {
    return {
      detail: `Input ${dims(result)} exceeds ${MAX_INPUT}×${MAX_INPUT}`,
      title: "Input too large",
      message: `Integer scale accepts inputs up to ${MAX_INPUT}×${MAX_INPUT} px.`,
    };
  }
  if (record.data === undefined) {
    const title = record.isError
      ? "Could not check scale input"
      : "Checking scale input…";
    return { detail: title, title, message: undefined };
  }
  if (!record.data.hasScaleInput) {
    return {
      detail: "Grid preparation required",
      title: prepareGridTitle,
      message: "Apply Grid to the current Candidate before scaling it.",
      openGrid: true,
    };
  }
  return null;
}

function ScaleBlocked({
  blocker,
}: {
  blocker: NonNullable<ReturnType<typeof scaleBlocker>>;
}) {
  return blocker.openGrid === true ? (
    <PrepareGrid message={blocker.message} />
  ) : (
    <Notice tone="warning" title={blocker.title}>
      {blocker.message}
    </Notice>
  );
}

function scalePanes(
  result: { resultId: string; width: number; height: number },
  image: ReturnType<typeof useResultImage>,
  output: { width: number; height: number },
  factor: number,
  supported: boolean
) {
  const resultLabel = shortId("C", result.resultId);
  const afterCaption = supported
    ? ["Preview", dims(output), "not applied"]
    : [resultLabel, dims(result), "saved"];

  const before: StagePane | undefined = image.isSuccess
    ? {
        role: "Before",
        caption: ["Input", dims(result)],
        canvasLabel: `${resultLabel} input`,
        src: image.data,
        width: result.width,
        height: result.height,
        identity: `${result.resultId}-input`,
        pixelGrid: true,
      }
    : undefined;
  // Nearest repetition adds no detail, so the input frame is an exact preview
  // of the scaled look; the caption carries the output size.
  const after: StagePane = image.isSuccess
    ? {
        role: "After",
        caption: afterCaption,
        zoomFactor: supported ? factor : undefined,
        canvasLabel: supported
          ? `Preview at ${factor}×`
          : `${resultLabel} saved result`,
        src: image.data,
        width: result.width,
        height: result.height,
        identity: `${result.resultId}-scale-preview`,
        pixelGrid: true,
      }
    : {
        role: "After",
        caption: afterCaption,
        message: image.isError
          ? "Input preview unavailable."
          : "Reading image…",
        alert: image.isError,
      };

  return { before, after };
}

function scaleInputLabel(revision: boolean, prepared: boolean) {
  if (revision) {
    return "Revision";
  }
  return prepared ? "Prepared Candidate" : "Candidate";
}

export function ScaleTool() {
  const env = useEditorEnv();
  const current = useEditorCurrent();
  const { result } = current;
  const image = useResultImage(result);
  const { size: source, prepared } = useSourceImage(result);
  const [settings, setSettings] = useToolSettings("scale");
  const factor = settings?.factor ?? 2;
  const readOnly = useSelector(env.store, (state) => state.readOnly);
  const longest = Math.max(result.width, result.height);
  const max = Math.min(MAX_FACTOR, Math.floor(MAX_OUTPUT / longest));
  const record = useQuery(
    env.catalog.record.queryOptions({
      input: { projectId: env.projectId, resultId: result.resultId },
      networkMode: "always",
      retry: false,
    })
  );
  const blocker = scaleBlocker(env, current, record);
  const supported = blocker === null;
  const inputLabel = scaleInputLabel(
    env.identity.kind === "revision" && !current.edited,
    prepared
  );
  const apply = useEditorSave(
    env.editing.applyIntegerScale.mutationOptions({ networkMode: "always" }),
    (scaled) => ({
      tool: "scale",
      label: `${scaled.settings.factor}× scale`,
      result: scaled.candidate,
    })
  );
  const output = {
    width: result.width * factor,
    height: result.height * factor,
  };
  const { before, after } = scalePanes(
    result,
    image,
    output,
    factor,
    supported
  );

  let status: StageStatus = {
    tone: "success",
    title: `${factor}× nearest preview`,
    detail: "Apply saves and verifies the PNG",
  };
  if (apply.isPending) {
    status = {
      tone: "data",
      title: `Scaling ${factor}×…`,
      detail: "Verifying the saved PNG",
    };
  } else if (!supported) {
    status = {
      tone: "warning",
      title: "Integer scale unavailable",
      detail: blocker.detail,
    };
  }

  const inspector = (
    <InspectorPanel title="Integer scale" badge="local · nearest">
      <InspectorSection label="INPUT" rule="none">
        <Facts
          label="Input"
          rows={[
            [inputLabel, dims(result)],
            ["Source (unchanged)", source ? dims(source) : "—"],
          ]}
        />
      </InspectorSection>
      <InspectorSection label="SCALE FACTOR">
        <FactorStepper
          factor={factor}
          max={Math.max(2, max)}
          disabled={!supported || readOnly || apply.saving}
          onChange={(next) => {
            apply.reset();
            setSettings({ factor: next });
          }}
        />
        <Facts
          label="Output"
          rows={[
            [
              supported ? "Output" : "Current",
              dims(supported ? output : result),
            ],
          ]}
        />
      </InspectorSection>
      {supported && (
        <InspectorSection label="VALIDATION">
          <BlockIllustration factor={factor} />
          <p className="editor-scale-rule">
            Every input RGBA pixel becomes a {factor}×{factor} identical block.
          </p>
        </InspectorSection>
      )}
      <InspectorActions>
        {blocker && <ScaleBlocked blocker={blocker} />}
        {apply.isError && (
          <Notice tone="danger" title="Scale failed" role="alert">
            {message(apply.error)}
          </Notice>
        )}
        {blocker?.openGrid !== true && (
          <>
            <ActionButton
              variant="secondary"
              disabled={factor === 2 || apply.saving}
              onClick={() => {
                apply.reset();
                setSettings(undefined);
              }}
            >
              Reset
            </ActionButton>
            <ActionButton
              disabled={!supported || readOnly || apply.saving}
              onClick={() => {
                apply.mutate({
                  projectId: env.projectId,
                  resultId: result.resultId,
                  factor,
                });
              }}
            >
              Apply {factor}×
            </ActionButton>
          </>
        )}
      </InspectorActions>
    </InspectorPanel>
  );

  return (
    <EditorFrame
      tool="scale"
      unapplied={supported}
      status={status}
      before={before}
      after={after}
      dockHint={`${factor}×`}
      inspector={inspector}
      trueSize={scaleTrueSize(image.data, result, output, supported)}
    />
  );
}
