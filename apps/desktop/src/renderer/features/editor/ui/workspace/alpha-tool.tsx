import type { BackgroundInspection, Candidate } from "@gameartcraft/contracts";
import { Slider } from "@gameartcraft/ui/components/slider";
import {
  keepPreviousData,
  skipToken,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo } from "react";

import { alphaChanges, edgePixel } from "../../canvas/pixel-stats";
import type { AlphaStats } from "../../canvas/pixel-stats";
import { selectTool } from "../../store/editor-store";
import {
  backgroundErrorMessage,
  TOO_LARGE_DETAIL,
  TOO_LARGE_TITLE,
} from "./background-errors";
import { useReportUnapplied } from "./draft-guard";
import {
  didSave,
  useEditorSave,
  useEditorCurrent,
  usePixelStats,
  useResultImage,
} from "./editor-current";
import { dims, useEditorEnv, useResultLabel } from "./editor-env";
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
import type { Tone } from "./inspector-kit";
import { useToolSettings } from "./tool-settings";
import { useSettledPreviewInput } from "./use-settled-preview-input";

const UNAVAILABLE = "Could not preview this cutoff. Try again.";
const READ_FAILED = "Could not read this image’s transparency.";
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

function px(count: number | undefined) {
  return count === undefined ? "—" : `${count.toLocaleString("en-US")} px`;
}

function DecodeFacts({ stats }: { stats: AlphaStats | undefined }) {
  return (
    <Facts
      label="Decoded alpha"
      rows={[
        ["Solid", px(stats && stats.opaque + stats.nearlySolid)],
        ["Soft edges", px(stats?.soft)],
        [
          "Clear",
          px(
            stats &&
              stats.transparent + stats.partial - stats.soft - stats.nearlySolid
          ),
        ],
      ]}
    />
  );
}

interface AlphaCopy {
  tone: Tone;
  title: string;
  detail: string;
}

type AlphaState = "clean" | "native" | "local" | "opaque";

/** A pixel-art image whose edges are already on or off has nothing to cut. */
function alphaState(alpha: BackgroundInspection, hd: boolean): AlphaState {
  if (!alpha.hasTransparency) {
    return "opaque";
  }
  if (hd) {
    return "native";
  }
  if (alpha.sampleColor !== undefined) {
    return "local";
  }
  return alpha.hasPartialAlpha ? "native" : "clean";
}

const alphaLabels: Record<AlphaState, string> = {
  clean: "clean edges",
  native: "transparent",
  local: "background left",
  opaque: "opaque",
};

const alphaNotes: Record<Exclude<AlphaState, "native">, AlphaCopy> = {
  clean: {
    tone: "success",
    title: "Edges are already clean",
    detail: "No partly transparent pixels left.",
  },
  local: {
    tone: "warning",
    title: "Background still there",
    detail:
      "Only erased or added pixels are transparent. Remove the background first.",
  },
  opaque: {
    tone: "warning",
    title: "No transparency",
    detail:
      "This image has no transparent pixels. Remove the background first.",
  },
};

function alphaCopy(
  state: AlphaState,
  alpha: BackgroundInspection,
  hd: boolean
): AlphaCopy {
  if (!alpha.hasVisiblePixels) {
    return {
      tone: "danger",
      title: "No visible content",
      detail: "Every pixel is fully transparent. Undo or open another image.",
    };
  }
  if (state !== "native") {
    return alphaNotes[state];
  }
  if (!alpha.hasPartialAlpha) {
    return {
      tone: "success",
      title: "Native alpha detected",
      detail: "The background is already transparent.",
    };
  }
  return hd
    ? {
        tone: "data",
        title: "Native alpha detected",
        detail: "HD artwork keeps its soft edges through every edit.",
      }
    : {
        tone: "data",
        title: "Soft edges",
        detail: "Some edge pixels are partly transparent.",
      };
}

/** Alpha without a cutoff to choose: clean edges, HD artwork, an image that
 * still has its background, or one too large to process. */
function AlphaFacts({
  input,
  alpha,
}: {
  input: Candidate;
  alpha: BackgroundInspection;
}) {
  const { hd, store } = useEditorEnv();
  const png = useResultImage(input);
  const stats = usePixelStats(png.data, true);
  const label = useResultLabel(input);
  const state = alphaState(alpha, hd);
  const copy = alphaCopy(state, alpha, hd);
  // HD artwork keeps its gradual alpha without the component analysis limit.
  const tooLarge =
    !hd && state === "native" && alpha.exceedsProcessingLimit === true;
  return (
    <EditorFrame
      tool="alpha"
      loading={png.isPending}
      status={tooLarge ? { ...copy, title: TOO_LARGE_TITLE } : copy}
      before={resultPane("Before", input, [label, dims(input)], png, hd)}
      after={resultPane(
        "After",
        input,
        [label, alphaLabels[state], dims(input)],
        png,
        hd
      )}
      dockHint={state === "clean" ? "clean" : undefined}
      inspector={
        <InspectorPanel title="Alpha" badge={alphaLabels[state]}>
          <InspectorSection rule="none">
            <Notice tone={copy.tone} title={`${copy.title}.`}>
              {copy.detail}
            </Notice>
            {tooLarge && (
              <Notice tone="warning" title={TOO_LARGE_TITLE} role="alert">
                {TOO_LARGE_DETAIL}
              </Notice>
            )}
          </InspectorSection>
          <InspectorSection label="PIXELS">
            <DecodeFacts stats={stats.data} />
          </InspectorSection>
          <InspectorActions>
            <ActionButton
              variant="secondary"
              onClick={() => {
                const edge = stats.data && edgePixel(stats.data);
                store.setState((previous) => ({
                  ...previous,
                  compare: "after",
                  zoom: 16,
                  // Moves the edge pixel to the middle of the canvas.
                  pan: edge
                    ? {
                        x: 0.5 - (edge.x + 0.5) / input.width,
                        y: 0.5 - (edge.y + 0.5) / input.height,
                      }
                    : previous.pan,
                }));
              }}
            >
              Inspect alpha
            </ActionButton>
            {(state === "opaque" || state === "local") && (
              <ActionButton
                onClick={() => {
                  store.setState((previous) => selectTool(previous, "cutout"));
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
              label: `After · ${dims(input)}`,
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

type Changes = NonNullable<ReturnType<typeof alphaChanges>>;

function previewMessage(error: unknown, threshold: number | null) {
  if (error !== null) {
    return backgroundErrorMessage(error, UNAVAILABLE);
  }
  return threshold === null
    ? "Enter a whole number from 0 to 255."
    : "Preparing the preview…";
}

function thresholdStatus({
  saved,
  threshold,
  waiting,
  applying,
  previewError,
  applyError,
  unchanged,
}: {
  /** The current result already has this cutoff. */
  saved: string | undefined;
  threshold: number | null;
  waiting: boolean;
  applying: boolean;
  previewError: unknown;
  applyError: unknown;
  unchanged: boolean;
}): StageStatus {
  if (threshold === null) {
    return {
      tone: "danger",
      title: "Check the cutoff",
      detail: "Enter a whole number from 0 to 255",
    };
  }
  if (applying) {
    return {
      tone: "data",
      title: `Applying alpha ${threshold}…`,
      detail: "Saving the PNG",
    };
  }
  const error = applyError ?? previewError;
  if (error !== null) {
    return {
      tone: "danger",
      title: applyError === null ? "Preview failed" : "Alpha not applied",
      detail: backgroundErrorMessage(error, UNAVAILABLE),
    };
  }
  if (saved !== undefined) {
    return {
      tone: "success",
      title: `Alpha ${threshold} · saved`,
      detail: saved,
    };
  }
  const title = `Alpha cutoff ${threshold}`;
  if (waiting) {
    return { tone: "data", title, detail: "Preparing the preview…" };
  }
  return unchanged
    ? { tone: "muted", title, detail: `No pixels change at ${threshold}` }
    : { tone: "data", title, detail: "Preview · not applied" };
}

/** Bars use a square-root scale so a few soft pixels stay visible next to
 * hundreds of solid ones; bands below the cutoff that hold visible pixels are
 * the ones a threshold clears. */
function AlphaHistogram({
  stats,
  cutoff,
  saved,
}: {
  stats: AlphaStats;
  cutoff: number;
  saved: number | null;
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
      {saved !== null && (
        <i
          className="editor-alpha-marker"
          data-kind="saved"
          style={{ left: `${(saved / 255) * 100}%` }}
        />
      )}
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
  saved,
  disabled,
  stats,
  onChange,
}: {
  value: string;
  threshold: number | null;
  initial: number;
  saved: number | null;
  disabled: boolean;
  stats: AlphaStats | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const cutoff = threshold ?? initial;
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
        {stats !== undefined && stats.partial > 0 && (
          <AlphaHistogram stats={stats} cutoff={cutoff} saved={saved} />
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
          <span>0 · keeps more</span>
          <span>255 · keeps less</span>
        </div>
        <Hint tone={threshold === null ? "danger" : undefined}>
          {threshold === null
            ? "Enter a whole number from 0 to 255."
            : `Pixels below ${threshold} become clear. The rest become solid.`}
        </Hint>
      </div>
    </InspectorSection>
  );
}

function resultRows(
  preview: ThresholdPreview | undefined,
  after: AlphaStats | undefined,
  changes: Changes | null | undefined
): readonly (readonly [string, string, Tone?])[] {
  const size = ["Size", preview === undefined ? "—" : dims(preview)] as const;
  if (changes === null) {
    // A cutoff on another size has no pixel-by-pixel difference to count.
    return [
      ["Solid", px(after?.opaque)],
      ["Clear", px(after?.transparent)],
      size,
    ];
  }
  return [
    ["Made clear", px(changes?.cleared)],
    ["Made solid", px(changes?.solid)],
    ...(changes !== undefined && changes.restored > 0
      ? ([["Brought back", px(changes.restored)]] as const)
      : []),
    size,
  ];
}

function previewPane(
  input: Candidate,
  preview: ThresholdPreview | undefined,
  threshold: number | null,
  message: string,
  alert: boolean
): StagePane {
  if (preview === undefined) {
    return {
      role: "After",
      caption: ["Preview"],
      message,
      alert,
    };
  }
  return {
    role: "After",
    caption: ["Preview", dims(preview)],
    tail: ["not applied"],
    canvasLabel: "Alpha threshold preview",
    src: preview.png,
    width: preview.width,
    height: preview.height,
    identity: `threshold-${input.resultId}`,
    frameVersion: threshold ?? 0,
    pixelGrid: true,
  };
}

function useThresholdPreview(
  input: { projectId: string; resultId: string },
  threshold: number | null
) {
  const {
    editing: { previewAlphaThreshold },
  } = useEditorEnv();
  const { projectId, resultId } = input;
  const request = useMemo(
    () => (threshold === null ? undefined : { projectId, resultId, threshold }),
    [projectId, resultId, threshold]
  );
  const settled = useSettledPreviewInput(
    request,
    previewAlphaThreshold.key({ type: "query" })
  );
  const query = useQuery({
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
  const settling = request !== settled;
  return {
    query,
    error: settling ? null : query.error,
    waiting:
      request !== undefined &&
      (settling || query.isFetching || query.isPlaceholderData),
    shownThreshold: query.isPlaceholderData
      ? null
      : (settled?.threshold ?? null),
  };
}

interface ThresholdInput {
  input: Candidate;
  savedThreshold: number | null;
}

function useAlphaChanges(
  before: AlphaStats | undefined,
  after: AlphaStats | undefined
) {
  return useMemo(
    () =>
      before === undefined || after === undefined
        ? undefined
        : alphaChanges(before, after),
    [before, after]
  );
}

function useThresholdSave() {
  const { editing, projectId } = useEditorEnv();
  const queries = useQueryClient();
  return useEditorSave(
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
}

function useThreshold({ input, savedThreshold }: ThresholdInput) {
  const { projectId } = useEditorEnv();
  const initial = savedThreshold ?? DEFAULT_THRESHOLD;
  const [cutoff, setCutoff] = useToolSettings("alpha");
  const value = cutoff ?? String(initial);
  const threshold = parseThreshold(value);
  const png = useResultImage(input);
  const { data: before } = usePixelStats(png.data, true);
  const { resultId } = input;
  const showingSaved = threshold !== null && threshold === savedThreshold;
  const preview = useThresholdPreview(
    { projectId, resultId },
    showingSaved ? null : threshold
  );
  const shown = showingSaved ? undefined : preview.query.data;
  const after = usePixelStats(shown?.png, true);
  const changes = useAlphaChanges(before, after.data);
  const apply = useThresholdSave();
  const waiting = !showingSaved && preview.waiting;
  const changedPixels = shown?.changedPixels;
  const unchanged = !waiting && changedPixels === 0;
  const canApply = [
    !showingSaved,
    !waiting,
    (changedPixels ?? 0) > 0,
    preview.query.isSuccess,
    !apply.saving,
  ].every(Boolean);
  const edited = value !== String(initial);
  return {
    initial,
    value,
    threshold,
    png,
    before,
    showingSaved,
    preview,
    shown,
    after: after.data,
    changes,
    apply,
    waiting,
    unchanged,
    canApply,
    edited,
    unapplied: edited && !unchanged,
    /** The canvas shows a cutoff the current result does not have. */
    previewing: !showingSaved && !unchanged && (edited || shown !== undefined),
    loading: !showingSaved && preview.error === null && shown === undefined,
    handleChange: (next: string | undefined) => {
      setCutoff(next);
      apply.reset();
    },
    save: async () =>
      canApply &&
      threshold !== null &&
      (await didSave(
        async () => await apply.mutateAsync({ projectId, resultId, threshold })
      )),
  };
}

function ThresholdInspector({
  saved,
  alpha,
}: {
  saved: number | null;
  alpha: ReturnType<typeof useThreshold>;
}) {
  const { threshold, showingSaved, preview, apply } = alpha;
  return (
    <InspectorPanel title="Alpha threshold">
      <CutoffSection
        value={alpha.value}
        threshold={threshold}
        initial={alpha.initial}
        saved={saved}
        disabled={apply.saving}
        stats={alpha.before}
        onChange={alpha.handleChange}
      />
      <InspectorSection label="RESULT">
        {showingSaved ? (
          <DecodeFacts stats={alpha.before} />
        ) : (
          <Facts
            label="Threshold result"
            rows={resultRows(alpha.shown, alpha.after, alpha.changes)}
          />
        )}
        {alpha.unchanged && !showingSaved && (
          <Hint>No pixels change at {threshold}.</Hint>
        )}
        {preview.error !== null && (
          <Notice
            tone="danger"
            title="Preview failed"
            role="alert"
            action={
              <ActionButton
                variant="secondary"
                onClick={() => {
                  void preview.query.refetch();
                }}
              >
                Retry preview
              </ActionButton>
            }
          >
            {backgroundErrorMessage(preview.error, UNAVAILABLE)}
          </Notice>
        )}
        {apply.isError && (
          <Notice tone="danger" title="Not saved" role="alert">
            {backgroundErrorMessage(
              apply.error,
              "Could not save this cutoff. Try again."
            )}
          </Notice>
        )}
      </InspectorSection>
      <InspectorActions>
        <ActionButton
          variant="secondary"
          disabled={apply.saving || !alpha.edited}
          onClick={() => {
            alpha.handleChange(undefined);
          }}
        >
          Reset
        </ActionButton>
        <ActionButton
          disabled={!alpha.canApply}
          onClick={() => {
            void alpha.save();
          }}
        >
          {apply.isPending ? "Applying…" : `Apply ${threshold ?? ""}`.trim()}
        </ActionButton>
      </InspectorActions>
    </InspectorPanel>
  );
}

/** Chooses which soft pixels stay. The core resolves the image from before an
 * earlier cutoff, so a new cutoff can bring pixels back. */
function Threshold({ input, savedThreshold }: ThresholdInput) {
  const alpha = useThreshold({ input, savedThreshold });
  const { value, threshold, png, showingSaved, preview, shown, apply } = alpha;
  const label = useResultLabel(input);
  // A saved cutoff is compared with the image it was applied to.
  const { input: opened } = useEditorEnv();
  const { steps } = useEditorCurrent();
  const previous =
    showingSaved && steps.at(-1)?.tool === "alpha"
      ? (steps.at(-2)?.result ?? opened)
      : undefined;
  const previousPng = useResultImage(previous ?? input);
  const previousLabel = useResultLabel(previous ?? input);
  useReportUnapplied("alpha", alpha.unapplied);
  return (
    <EditorFrame
      tool="alpha"
      loading={alpha.loading}
      pending={
        alpha.previewing
          ? {
              kind: "preview",
              label: `an alpha cutoff of ${value}`,
              ready: alpha.canApply,
              apply: alpha.save,
            }
          : undefined
      }
      status={thresholdStatus({
        saved: showingSaved ? `${label} · ${dims(input)}` : undefined,
        threshold,
        waiting: alpha.waiting,
        applying: apply.isPending,
        previewError: preview.error,
        applyError: apply.error,
        unchanged: alpha.unchanged,
      })}
      before={
        previous
          ? resultPane(
              "Before",
              previous,
              [previousLabel, dims(previous)],
              previousPng,
              false
            )
          : resultPane("Before", input, [label, dims(input)], png, false)
      }
      after={
        showingSaved
          ? resultPane(
              "After",
              input,
              [label, dims(input), "saved"],
              png,
              false
            )
          : previewPane(
              input,
              shown,
              preview.shownThreshold,
              previewMessage(preview.error, threshold),
              preview.error !== null
            )
      }
      dockHint={threshold === null ? "—" : String(threshold)}
      inspector={<ThresholdInspector saved={savedThreshold} alpha={alpha} />}
    />
  );
}

function Inspecting({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  const { hd } = useEditorEnv();
  const { result } = useEditorCurrent();
  const png = useResultImage(result);
  const failed = error !== null;
  return (
    <EditorFrame
      tool="alpha"
      loading={!failed}
      status={
        failed
          ? {
              tone: "danger",
              title: "Alpha unavailable",
              detail: backgroundErrorMessage(error, READ_FAILED),
            }
          : {
              tone: "muted",
              title: "Checking transparency…",
              detail: "Reading the saved image",
            }
      }
      after={resultPane("After", result, ["Current", dims(result)], png, hd)}
      inspector={
        <InspectorPanel title="Alpha">
          <InspectorSection rule="none">
            {failed && (
              <Notice
                tone="danger"
                title="Alpha unavailable"
                role="alert"
                action={
                  <ActionButton variant="secondary" onClick={onRetry}>
                    Try again
                  </ActionButton>
                }
              >
                {backgroundErrorMessage(error, READ_FAILED)}
              </Notice>
            )}
            {!failed && <Hint>Checking transparency…</Hint>}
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
    return (
      <Inspecting
        error={inspection.error}
        onRetry={() => {
          void inspection.refetch();
        }}
      />
    );
  }
  // An applied cutoff left clean edges, but can still be changed.
  const preserved = data.hasPreservedPartialAlpha === true;
  const adjustable =
    !env.hd &&
    data.exceedsProcessingLimit !== true &&
    // A cutoff that hid every pixel must stay adjustable to bring them back.
    (preserved ||
      (data.hasVisiblePixels && alphaState(data, false) === "native"));
  return adjustable ? (
    <Threshold
      input={result}
      savedThreshold={preserved ? (data.threshold ?? null) : null}
    />
  ) : (
    <AlphaFacts input={result} alpha={data} />
  );
}
