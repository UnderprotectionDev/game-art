import type { BackgroundInspection, Candidate } from "@gameartcraft/contracts";
import { Slider } from "@gameartcraft/ui/components/slider";
import { ORPCError } from "@orpc/client";
import {
  keepPreviousData,
  skipToken,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo } from "react";

import { clearedBelow } from "../../canvas/pixel-stats";
import type { AlphaStats, PixelStats } from "../../canvas/pixel-stats";
import { selectTool } from "../../store/editor-store";
import {
  backgroundErrorMessage,
  TOO_LARGE_DETAIL,
  TOO_LARGE_TITLE,
} from "./background-errors";
import {
  useEditorSave,
  useEditorCurrent,
  usePixelStats,
  useResultImage,
} from "./editor-current";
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
import { useToolSettings } from "./tool-settings";
import { useSettledPreviewInput } from "./use-settled-preview-input";

const UNAVAILABLE = "Alpha threshold preview unavailable.";
const DEFAULT_THRESHOLD = 128;

interface ThresholdPreview {
  png: string;
  width: number;
  height: number;
}

function parseThreshold(value: string) {
  const number = value.trim() === "" ? Number.NaN : Number(value);
  return Number.isInteger(number) && number >= 0 && number <= 255
    ? number
    : null;
}

/** Errors that mean "this result has no threshold input", not a failure. */
function thresholdNotice(error: unknown) {
  if (!(error instanceof ORPCError)) {
    return null;
  }
  if (error.code === "ARTIFACT_UNAVAILABLE") {
    return "No verified pre-threshold PNG for this result.";
  }
  if (error.code === "UNSUPPORTED_PROFILE") {
    return "Gradated alpha preserved — binary threshold unavailable.";
  }
  return null;
}

function resultPane(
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
    message: png.isError ? "Preview unavailable." : "Reading image…",
    alert: png.isError,
  };
}

function useInputLabel(input: Candidate) {
  const env = useEditorEnv();
  return input.resultId === env.input.resultId
    ? env.identity.inputLabel
    : shortId("C", input.resultId);
}

function px(count: number | undefined) {
  return count === undefined ? "—" : `${count.toLocaleString("en-US")} px`;
}

function DecodeFacts({
  alpha,
  stats,
}: {
  alpha: BackgroundInspection;
  stats: AlphaStats | undefined;
}) {
  return (
    <Facts
      label="Decoded alpha"
      rows={[
        ["Format", alpha.hasTransparency ? "RGBA" : "RGBA · opaque"],
        ["Opaque", px(stats?.opaque)],
        [
          "Partial alpha",
          px(stats?.partial),
          alpha.hasPartialAlpha ? "warning" : undefined,
        ],
        [
          "Transparent",
          px(stats?.transparent),
          alpha.hasVisiblePixels ? undefined : "danger",
        ],
      ]}
    />
  );
}

function nativeStatus(
  alpha: BackgroundInspection,
  error: unknown
): StageStatus {
  if (error !== null) {
    return {
      tone: "danger",
      title: "Native alpha not saved",
      detail: backgroundErrorMessage(error, UNAVAILABLE),
    };
  }
  if (!alpha.hasTransparency) {
    return {
      tone: "warning",
      title: "Opaque image · no alpha",
      detail: "Remove the background first",
    };
  }
  return {
    tone: alpha.hasPartialAlpha ? "warning" : "success",
    title: "Native alpha · preserved input",
    detail: alpha.hasPartialAlpha
      ? "Partial alpha retained · no threshold yet"
      : "Binary transparency · no threshold needed",
  };
}

function AlphaInputNotice({
  opacity,
  prepared,
  hd,
}: {
  opacity: "native" | "local" | "opaque";
  prepared: boolean;
  hd: boolean;
}) {
  if (opacity === "native") {
    return (
      <Notice
        tone="data"
        title={prepared ? "Gradated alpha preserved" : "Native alpha detected"}
      >
        {hd
          ? "Local edits retain the native alpha channel."
          : "Partial alpha is retained until you explicitly calculate a threshold."}
      </Notice>
    );
  }
  if (opacity === "local") {
    return (
      <Notice tone="warning" title="Local transparency">
        Only erased or added pixels are transparent. Remove the background
        first.
      </Notice>
    );
  }
  return (
    <Notice tone="warning" title="No transparency">
      This image has no alpha to threshold. Remove the background first.
    </Notice>
  );
}

const alphaLabels = {
  native: "native RGBA",
  local: "local alpha",
  opaque: "opaque",
} as const;

function inputOpacity(alpha: BackgroundInspection, hd: boolean) {
  if (!alpha.hasTransparency) {
    return "opaque";
  }
  return !hd && alpha.sampleColor !== undefined ? "local" : "native";
}

/** Not yet background-prepared: inspect native alpha, adopt it as the
 * preserved threshold input, or send an opaque image to Cutout. */
function NativeAlpha({
  input,
  alpha,
  prepared = false,
}: {
  input: Candidate;
  alpha: BackgroundInspection;
  prepared?: boolean;
}) {
  const { editing, projectId, hd, store } = useEditorEnv();
  const queries = useQueryClient();
  const png = useResultImage(input);
  const stats = usePixelStats(png.data, hd);
  const label = useInputLabel(input);
  const adopt = useEditorSave(
    editing.applyBackground.mutationOptions({
      networkMode: "always",
      retry: false,
    }),
    async (saved) => {
      await queries.invalidateQueries({
        queryKey: editing.listBackgroundResults.queryOptions({
          input: { projectId },
        }).queryKey,
      });
      return { tool: "alpha", label: "Native alpha", result: saved.candidate };
    }
  );
  const opacity = inputOpacity(alpha, hd);
  const native = opacity === "native";
  const alphaLabel = alphaLabels[opacity];
  const canAdopt = native && !prepared;
  // HD artwork keeps its gradual alpha without the component analysis limit.
  const tooLarge = canAdopt && !hd && alpha.exceedsProcessingLimit === true;
  const adoptLabel = hd ? "Preserve native alpha" : "Set threshold";
  return (
    <EditorFrame
      tool="alpha"
      status={
        opacity === "local"
          ? {
              tone: "warning",
              title: "Local transparency",
              detail: "Remove the background first",
            }
          : nativeStatus(alpha, adopt.error)
      }
      before={resultPane(
        "Before",
        input,
        [label, "preserved alpha input", dims(input)],
        png,
        hd
      )}
      after={resultPane(
        "After",
        input,
        ["Current", alphaLabel, dims(input)],
        png,
        hd
      )}
      dockHint={native ? "native" : alphaLabel}
      inspector={
        <InspectorPanel
          title="Alpha inspection"
          badge={alphaLabel}
          badgeTone={native ? "data" : "warning"}
        >
          <InspectorSection label="DECODE" rule="none">
            <DecodeFacts alpha={alpha} stats={stats.data} />
          </InspectorSection>
          <InspectorSection label="PRESERVED INPUT">
            <AlphaInputNotice opacity={opacity} prepared={prepared} hd={hd} />
            {!alpha.hasVisiblePixels && (
              <Notice tone="danger" title="No visible content" role="alert">
                Manual review required.
              </Notice>
            )}
            {tooLarge && (
              <Notice tone="warning" title={TOO_LARGE_TITLE} role="alert">
                {TOO_LARGE_DETAIL}
              </Notice>
            )}
            {adopt.isError && (
              <Notice tone="danger" title="Not saved" role="alert">
                {backgroundErrorMessage(adopt.error, UNAVAILABLE)}
              </Notice>
            )}
          </InspectorSection>
          <InspectorActions>
            <ActionButton
              variant="secondary"
              onClick={() => {
                store.setState((state) => ({
                  ...state,
                  compare: "after",
                  zoom: 16,
                }));
              }}
            >
              Inspect alpha
            </ActionButton>
            {canAdopt && (
              <ActionButton
                disabled={adopt.saving || !alpha.hasVisiblePixels || tooLarge}
                onClick={() => {
                  adopt.mutate({
                    projectId,
                    resultId: input.resultId,
                    method: "nativeAlpha",
                    profile: hd ? "preserveGradients" : "singleObject",
                  });
                }}
              >
                {adopt.isPending ? "Preparing…" : adoptLabel}
              </ActionButton>
            )}
            {!native && (
              <ActionButton
                onClick={() => {
                  store.setState((state) => selectTool(state, "cutout"));
                }}
              >
                Remove background
              </ActionButton>
            )}
          </InspectorActions>
        </InspectorPanel>
      }
      trueSize={
        png.isSuccess
          ? {
              label: `Current · ${dims(input)}`,
              src: png.data,
              width: input.width,
              height: input.height,
              smooth: hd,
            }
          : undefined
      }
    />
  );
}

function previewMessage(
  blocked: string | null,
  error: unknown,
  threshold: number | null
) {
  if (blocked !== null) {
    return blocked;
  }
  if (error !== null) {
    return backgroundErrorMessage(error, UNAVAILABLE);
  }
  if (threshold === null) {
    return "Enter an integer from 0 to 255.";
  }
  return "Recomputing threshold…";
}

function thresholdStatus({
  blocked,
  threshold,
  fetching,
  pending,
  error,
  cleared,
}: {
  cleared?: number;
  blocked: string | null;
  threshold: number | null;
  fetching: boolean;
  pending: boolean;
  error: unknown;
}): StageStatus {
  if (blocked !== null) {
    return {
      tone: "muted",
      title: "Alpha threshold unavailable",
      detail: blocked,
    };
  }
  if (pending) {
    return {
      tone: "data",
      title: `Applying alpha ${threshold ?? ""}`.trim(),
      detail: "Saving a new Candidate…",
    };
  }
  if (error !== null) {
    return {
      tone: "danger",
      title: "Threshold not saved",
      detail: backgroundErrorMessage(error, UNAVAILABLE),
    };
  }
  if (threshold === null) {
    return {
      tone: "warning",
      title: "Alpha threshold · invalid cutoff",
      detail: "Enter an integer from 0 to 255",
    };
  }
  return {
    tone: "data",
    title:
      cleared === undefined
        ? `Previewing alpha ${threshold}`
        : `Previewing alpha ${threshold} · ${cleared} px cleared`,
    detail: fetching
      ? "Recomputing from preserved input…"
      : "Not applied · Apply saves a new Candidate",
  };
}

/** Bars use a square-root scale so a few soft pixels stay visible next to
 * hundreds of solid ones; bands below the cutoff that hold visible pixels are
 * the ones a threshold clears. */
function AlphaHistogram({
  stats,
  cutoff,
  saved,
}: {
  stats: PixelStats;
  cutoff: number;
  saved: number;
}) {
  const bands = stats.histogram.map((count, band) =>
    band === 0 ? count + stats.transparent : count
  );
  const peak = Math.sqrt(Math.max(1, ...bands));
  return (
    <div className="editor-alpha-histogram" aria-hidden>
      {bands.map((count, band) => {
        const clears = band > 0 && count > 0 && band * 16 < cutoff;
        return (
          <span
            // Sixteen fixed alpha bands; the index is the band.
            // oxlint-disable-next-line react/no-array-index-key -- fixed-length band list
            key={band}
            data-clears={clears}
            style={{
              height: `${count === 0 ? 2 : Math.max(4, (Math.sqrt(count) / peak) * 60)}px`,
            }}
          />
        );
      })}
      <i
        className="editor-alpha-marker"
        data-kind="saved"
        style={{ left: `${(saved / 255) * 100}%` }}
      />
      <i
        className="editor-alpha-marker"
        data-kind="cutoff"
        style={{ left: `${(cutoff / 255) * 100}%` }}
      />
    </div>
  );
}

function CutoffSection({
  value,
  threshold,
  initial,
  disabled,
  stats,
  onChange,
}: {
  value: string;
  threshold: number | null;
  initial: number;
  disabled: boolean;
  stats: PixelStats | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const cutoff = threshold ?? initial;
  const cleared = stats === undefined ? undefined : clearedBelow(stats, cutoff);
  const keptAtSaved =
    stats === undefined
      ? undefined
      : (cleared?.count ?? 0) - clearedBelow(stats, initial).count;
  return (
    <InspectorSection rule="none">
      <div className="editor-alpha-cutoff">
        <div className="editor-alpha-value">
          <span aria-hidden>Cutoff</span>
          <WellField
            label="Alpha cutoff (0–255)"
            prefix={null}
            inputMode="numeric"
            value={value}
            invalid={threshold === null}
            disabled={disabled}
            onChange={onChange}
          />
        </div>
        {stats !== undefined && (
          <AlphaHistogram stats={stats} cutoff={cutoff} saved={initial} />
        )}
        <Slider
          aria-label="Alpha cutoff slider"
          min={0}
          max={255}
          step={1}
          value={[cutoff]}
          disabled={disabled}
          onValueChange={(next) => {
            onChange(String(Array.isArray(next) ? next[0] : next));
          }}
        />
        <div className="editor-alpha-scale" aria-hidden>
          <span>0 · clear</span>
          {keptAtSaved !== undefined && keptAtSaved > 0 && (
            <span data-tone="success">
              {initial} keeps {keptAtSaved} px
            </span>
          )}
          <span>255 · solid</span>
        </div>
        {threshold === null && (
          <Hint tone="danger">Enter an integer from 0 to 255.</Hint>
        )}
        {threshold !== null &&
          cleared !== undefined &&
          cleared.count > 0 &&
          cleared.range !== undefined && (
            <div className="editor-alpha-fix">
              <div>
                <b>
                  {cleared.count} px clear at {threshold}
                </b>
                <small>
                  α {cleared.range[0]}–{cleared.range[1]}
                  {stats?.partialEdge === undefined
                    ? ""
                    : ` · ${stats.partialEdge}`}
                </small>
              </div>
              {threshold !== initial && (
                <ActionButton
                  variant="secondary"
                  disabled={disabled}
                  onClick={() => {
                    onChange(undefined);
                  }}
                >
                  Set {initial}
                </ActionButton>
              )}
            </div>
          )}
      </div>
    </InspectorSection>
  );
}

function resultRows(
  stats: PixelStats | undefined,
  threshold: number | null,
  preview: ThresholdPreview | undefined
): readonly (readonly [string, string, "danger"?])[] {
  if (stats === undefined || threshold === null) {
    return [
      ["Cutoff", threshold === null ? "—" : String(threshold)],
      ["Output", preview === undefined ? "—" : dims(preview)],
    ];
  }
  const cleared = clearedBelow(stats, threshold).count;
  return [
    ["Kept opaque", `${stats.opaque + stats.partial - cleared} px`],
    ["Made transparent", `${cleared} px`, cleared > 0 ? "danger" : undefined],
  ];
}

function ThresholdInspector({
  blocked,
  value,
  threshold,
  initial,
  preview,
  stats,
  previewError,
  applyError,
  pending,
  saving,
  ready,
  onChange,
  onApply,
}: {
  blocked: string | null;
  value: string;
  threshold: number | null;
  initial: number;
  preview: ThresholdPreview | undefined;
  stats: PixelStats | undefined;
  previewError: unknown;
  applyError: unknown;
  pending: boolean;
  saving: boolean;
  ready: boolean;
  onChange: (value: string | undefined) => void;
  onApply: () => void;
}) {
  if (blocked !== null) {
    return (
      <InspectorPanel title="Alpha threshold" badge="from preserved input">
        <InspectorSection rule="none">
          <Notice tone="muted" title="Threshold unavailable">
            {blocked}
          </Notice>
        </InspectorSection>
      </InspectorPanel>
    );
  }
  return (
    <InspectorPanel title="Alpha threshold" badge="from preserved input">
      <CutoffSection
        value={value}
        threshold={threshold}
        initial={initial}
        disabled={saving}
        stats={stats}
        onChange={onChange}
      />
      <InspectorSection label="RESULT">
        <Facts
          label="Threshold result"
          rows={resultRows(stats, threshold, preview)}
        />
        {previewError !== null && (
          <Notice tone="danger" title="Preview failed" role="alert">
            {backgroundErrorMessage(previewError, UNAVAILABLE)}
          </Notice>
        )}
        {applyError !== null && (
          <Notice tone="danger" title="Not saved" role="alert">
            {backgroundErrorMessage(applyError, UNAVAILABLE)}
          </Notice>
        )}
      </InspectorSection>
      <InspectorActions>
        <ActionButton
          variant="secondary"
          disabled={saving || threshold === initial}
          onClick={() => {
            onChange(undefined);
          }}
        >
          Reset
        </ActionButton>
        <ActionButton disabled={!ready} onClick={onApply}>
          {pending ? "Applying…" : `Apply ${threshold ?? ""}`.trim()}
        </ActionButton>
      </InspectorActions>
    </InspectorPanel>
  );
}

function previewPane(
  input: Candidate,
  preview: ThresholdPreview | undefined,
  threshold: number | null,
  message: string,
  alert: boolean,
  hd: boolean
): StagePane {
  if (preview === undefined) {
    return {
      role: "After",
      caption: ["preview", "not applied"],
      message,
      alert,
    };
  }
  return {
    role: "After",
    caption: [
      "preview",
      dims(preview),
      ...(threshold === null ? [] : [`cutoff ${threshold}`]),
      "not applied",
    ],
    canvasLabel: "Alpha threshold preview",
    src: preview.png,
    width: preview.width,
    height: preview.height,
    identity: `threshold-${input.resultId}`,
    frameVersion: threshold ?? 0,
    smooth: hd,
    pixelGrid: !hd,
  };
}

function usablePreview(
  preview: {
    isSuccess: boolean;
    isPlaceholderData: boolean;
    isFetching: boolean;
  },
  applying: boolean
) {
  return (
    preview.isSuccess &&
    !preview.isPlaceholderData &&
    !preview.isFetching &&
    !applying
  );
}

function alphaTargetNotice(
  target: { width: number; height: number } | undefined,
  preview: ThresholdPreview | undefined
) {
  if (
    target === undefined ||
    preview === undefined ||
    dims(preview) === dims(target)
  ) {
    return null;
  }
  return (
    <Notice tone="data" title={`Grid target · ${dims(target)}`}>
      Alpha preview · {dims(preview)}
    </Notice>
  );
}

function alphaStatus(
  saved: string | undefined,
  draft: Parameters<typeof thresholdStatus>[0],
  stats: PixelStats | undefined
): StageStatus {
  if (saved !== undefined) {
    return {
      tone: "success",
      title: `Alpha ${draft.threshold} · saved`,
      detail: saved,
    };
  }
  return thresholdStatus({
    ...draft,
    cleared:
      stats === undefined || draft.threshold === null
        ? undefined
        : clearedBelow(stats, draft.threshold).count,
  });
}

/** A background-prepared result: recompute a binary cutoff from the
 * preserved pre-threshold PNG the core resolves through lineage. */
function Threshold({
  input,
  savedThreshold,
}: {
  input: Candidate;
  savedThreshold: number | null;
}) {
  const initial = savedThreshold ?? DEFAULT_THRESHOLD;
  const { editing, projectId, hd, target } = useEditorEnv();
  const queries = useQueryClient();
  const label = useInputLabel(input);
  const [cutoff, setCutoff] = useToolSettings("alpha");
  const value = cutoff ?? String(initial);
  const threshold = parseThreshold(value);
  const png = useResultImage(input);
  const stats = usePixelStats(png.data);
  const { resultId } = input;
  const showingSaved = threshold !== null && threshold === savedThreshold;
  const request = useMemo(
    () =>
      threshold === null || showingSaved
        ? undefined
        : { projectId, resultId, threshold },
    [projectId, resultId, showingSaved, threshold]
  );
  const { previewAlphaThreshold } = editing;
  const settled = useSettledPreviewInput(
    request,
    previewAlphaThreshold.key({ type: "query" })
  );
  const preview = useQuery({
    ...previewAlphaThreshold.queryOptions({
      input: settled ?? skipToken,
      retry: false,
      networkMode: "always",
    }),
    queryFn:
      settled === undefined
        ? skipToken
        : async () => await previewAlphaThreshold.call(settled),
    placeholderData: keepPreviousData,
  });
  const apply = useEditorSave(
    editing.applyAlphaThreshold.mutationOptions({
      networkMode: "always",
      retry: false,
    }),
    async (saved) => {
      await queries.invalidateQueries({
        queryKey: editing.listBackgroundResults.queryOptions({
          input: { projectId },
        }).queryKey,
      });
      return {
        tool: "alpha",
        label: `Alpha ${saved.settings.threshold ?? ""}`.trim(),
        result: saved.candidate,
      };
    }
  );
  const change = (next: string | undefined) => {
    setCutoff(next);
    apply.reset();
  };
  const waiting = request !== settled;
  const previewError = waiting ? null : preview.error;
  const blocked = thresholdNotice(previewError);
  const shown = blocked === null && !showingSaved ? preview.data : undefined;
  const ready =
    threshold !== null && !waiting && usablePreview(preview, apply.saving);
  return (
    <EditorFrame
      tool="alpha"
      unapplied={!showingSaved && shown !== undefined}
      status={alphaStatus(
        showingSaved ? `${label} · ${dims(input)}` : undefined,
        {
          blocked,
          threshold,
          fetching: waiting || preview.isFetching,
          pending: apply.isPending,
          error: apply.error,
        },
        stats.data
      )}
      before={resultPane(
        "Before",
        input,
        [label, "threshold input", "preserved"],
        png,
        hd
      )}
      after={
        showingSaved
          ? resultPane("After", input, [label, dims(input), "saved"], png, hd)
          : previewPane(
              input,
              shown,
              preview.isPlaceholderData ? null : (settled?.threshold ?? null),
              previewMessage(blocked, previewError, threshold),
              previewError !== null,
              hd
            )
      }
      dockHint={threshold === null ? "—" : String(threshold)}
      inspector={
        <ThresholdInspector
          blocked={blocked}
          value={value}
          threshold={threshold}
          initial={initial}
          preview={shown}
          stats={stats.data}
          previewError={blocked === null ? previewError : null}
          applyError={apply.error}
          pending={apply.isPending}
          saving={apply.saving}
          ready={ready}
          onChange={change}
          onApply={() => {
            if (ready) {
              apply.mutate({ projectId, resultId: input.resultId, threshold });
            }
          }}
        />
      }
      notice={alphaTargetNotice(target, shown)}
    />
  );
}

function Inspecting({ error }: { error: unknown }) {
  const { hd } = useEditorEnv();
  const { result } = useEditorCurrent();
  const png = useResultImage(result);
  const failed = error !== null;
  return (
    <EditorFrame
      tool="alpha"
      status={
        failed
          ? {
              tone: "danger",
              title: "Alpha unavailable",
              detail: backgroundErrorMessage(error, UNAVAILABLE),
            }
          : {
              tone: "muted",
              title: "Inspecting decoded alpha…",
              detail: "Local",
            }
      }
      after={resultPane("After", result, ["Current", dims(result)], png, hd)}
      inspector={
        <InspectorPanel title="Alpha inspection">
          <InspectorSection rule="none">
            {failed && (
              <Notice tone="danger" title="Alpha unavailable" role="alert">
                {backgroundErrorMessage(error, UNAVAILABLE)}
              </Notice>
            )}
            {!failed && <Hint>Inspecting decoded alpha…</Hint>}
          </InspectorSection>
        </InspectorPanel>
      }
    />
  );
}

export function AlphaTool() {
  const env = useEditorEnv();
  const { result } = useEditorCurrent();
  const inspection = useQuery(
    env.editing.inspectBackground.queryOptions({
      input: { projectId: env.projectId, resultId: result.resultId },
      retry: false,
      networkMode: "always",
    })
  );
  const { data } = inspection;
  if (data === undefined) {
    return <Inspecting error={inspection.error} />;
  }
  if (data.backgroundPrepared === true && !env.hd) {
    return <Threshold input={result} savedThreshold={data.threshold ?? null} />;
  }
  return (
    <NativeAlpha
      input={result}
      alpha={data}
      prepared={data.backgroundPrepared}
    />
  );
}
