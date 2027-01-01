import type {
  ApplyBackgroundInput,
  BackgroundCutoutPreviewResult,
  BackgroundInspection,
  Candidate,
} from "@gameartcraft/contracts";
import { Switch } from "@gameartcraft/ui/components/switch";
import { ORPCError } from "@orpc/client";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useCallback, useId, useMemo } from "react";
import type { ReactNode } from "react";

import type { AttachCanvasInteraction } from "../../../image-viewer/canvas/grid-canvas";
import { pickColorInteraction } from "../../canvas/pick-color";
import { drawPixelOutline } from "../../canvas/pixel-outline";
import { matchesOpaqueBorder } from "../../canvas/pixel-stats";
import {
  goToStep,
  noteEnclosedKept,
  selectTool,
} from "../../store/editor-store";
import {
  backgroundErrorMessage,
  TOO_LARGE_DETAIL,
  TOO_LARGE_TITLE,
} from "./background-errors";
import { useReportUnapplied } from "./draft-guard";
import {
  didSave,
  useEditorSave,
  useEditOriginal,
  useEditorCurrent,
  useEditorSaving,
  usePixelStats,
  useResultImage,
} from "./editor-current";
import { dims, shortId, useEditorEnv, useResultLabel } from "./editor-env";
import type { PendingChange } from "./editor-env";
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

const RESULT_UNAVAILABLE = "Background result unavailable.";
const PREVIEW_UNAVAILABLE = "Cutout preview unavailable.";
/** An edge that varies more than this holds art, not one background color. */
const EDGE_VARIATION_LIMIT = 64;
const HEX = /^#?(?<hex>[0-9a-f]{6})$/iu;

type Rgb = [number, number, number];

type BackgroundCutoutPreview = Extract<
  BackgroundCutoutPreviewResult,
  { Ok: unknown }
>["Ok"];

interface CutoutDraft {
  color: string;
  tolerance: string;
  removePieces: boolean;
  removeEnclosed: boolean;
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
  return {
    chromaKey: {
      color,
      tolerance,
      ...(draft.removePieces ? { removePieces: true } : {}),
      ...(draft.removeEnclosed ? { removeEnclosed: true } : {}),
    },
  };
}

function isAmbiguous(error: unknown) {
  return error instanceof ORPCError && error.code === "AMBIGUOUS_BACKGROUND";
}

/** Why the core refused this cutout, and the step that gets past it. */
interface SeparationProblem {
  title: string;
  detail: string;
  fix?: { tolerance: number } | { color: string } | "eraser";
}

function separationProblem(
  edge: number,
  color: Rgb,
  tolerance: number,
  sample: Rgb,
  suggested: number | undefined
): SeparationProblem {
  if (edge <= tolerance) {
    const lower = [suggested, edge].find(
      (value) => value !== undefined && value < tolerance
    );
    return lower === undefined
      ? {
          title: "Art too close in color",
          detail:
            "The art and the background are too close in color. Erase the background by hand.",
          fix: "eraser",
        }
      : {
          title: "Color distance too high",
          detail: `Color distance ${tolerance} also removes the art. Use a smaller one.`,
          fix: { tolerance: lower },
        };
  }
  if (edge <= EDGE_VARIATION_LIMIT) {
    const enough =
      suggested !== undefined &&
      suggested > edge &&
      hexColor(color) === hexColor(sample)
        ? suggested
        : edge;
    return {
      title: "Color distance too low",
      detail: `The image edge is not one flat color. Color distance ${enough} covers all of it.`,
      fix: { tolerance: enough },
    };
  }
  if (hexColor(color) !== hexColor(sample)) {
    return {
      title: "Not the edge color",
      detail: `${hexColor(color)} does not match the image edge. The edge starts with ${hexColor(sample)}.`,
      fix: { color: hexColor(sample) },
    };
  }
  return {
    title: "Image edge is not clear",
    detail: `Something other than ${hexColor(color)} touches the image edge. Erase it, then return to Cutout.`,
    fix: "eraser",
  };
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
  colorReset,
  onChange,
}: {
  draft: CutoutDraft;
  disabled: boolean;
  colorReset: boolean;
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
      {colorReset && (
        <Hint tone="warning">
          Background color reset because the previous color no longer matches
          the border.
        </Hint>
      )}
    </InspectorSection>
  );
}

function ToleranceSection({
  draft,
  disabled,
  automatic,
  onChange,
}: {
  draft: CutoutDraft;
  disabled: boolean;
  automatic: boolean;
  onChange: (value: string) => void;
}) {
  const tolerance = parseTolerance(draft.tolerance);
  const hint = automatic
    ? "Set for this image. Check it in After."
    : "Inspect the affected regions before applying.";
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
        {tolerance === null ? "Enter an integer from 0 to 255." : hint}
      </Hint>
    </InspectorSection>
  );
}

function describeEnclosed(count: number) {
  return count === 1
    ? "1 enclosed area has the background color"
    : `${count} enclosed areas have the background color`;
}

function EnclosedAreas({
  count,
  checked,
  highlighted,
  disabled,
  onChange,
}: {
  count: number;
  checked: boolean;
  highlighted: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  const kept = highlighted ? ", highlighted in After." : ".";
  return (
    <div className="editor-palette-toggle min-w-0! basis-full!">
      <label htmlFor={id} data-weight="regular">
        <b>Remove enclosed areas</b>
        <small>
          {describeEnclosed(count)}
          {checked ? " and will be removed." : kept}
        </small>
      </label>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => {
          onChange(next);
        }}
      />
    </div>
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

function OpenEraser({ primary = false }: { primary?: boolean }) {
  const { store } = useEditorEnv();
  return (
    <ActionButton
      variant={primary ? "default" : "secondary"}
      onClick={() => {
        store.setState((state) => selectTool(state, "eraser"));
      }}
    >
      Open Eraser
    </ActionButton>
  );
}

type Leftover = NonNullable<BackgroundInspection["leftover"]>;

function describeLeftover({ areas, rim }: Leftover) {
  return rim
    ? "Background edge left"
    : `${areas} enclosed ${areas === 1 ? "area" : "areas"} left`;
}

const clearRim = {
  distance: "a higher Color distance can clear them",
  original: "cut out the original again with a higher Color distance",
  eraser: "clear them with Eraser",
};

/** Names what is left and only a way to clear it that is on screen. */
function leftoverText(
  { color, rim }: Leftover,
  way: keyof typeof clearRim = "distance"
) {
  return rim
    ? `Pixels close to ${hexColor(color)} are still on the edge of the art, highlighted in After. If they do not belong to it, ${clearRim[way]}.`
    : `The background color ${hexColor(color)} is still inside the art, highlighted in After. Keep it if it belongs there.`;
}

function PreparedInspector({ soft }: { soft: boolean }) {
  return (
    <InspectorPanel
      title="Remove background"
      badge="prepared"
      badgeTone="success"
    >
      <InspectorSection rule="none">
        <Notice tone="success" title="Background already prepared">
          {soft
            ? "Its soft edges are kept. Alpha chooses which ones stay."
            : "Its edges are clean too, so there is nothing left to cut."}
        </Notice>
      </InspectorSection>
      {soft && (
        <InspectorActions>
          <OpenAlpha label="Open Alpha" primary />
        </InspectorActions>
      )}
    </InspectorPanel>
  );
}

function presence(value: boolean | undefined, yes: string, no: string) {
  if (value === undefined) {
    return "—";
  }
  return value ? yes : no;
}

function AppliedNotices({ leftover }: { leftover: Leftover | undefined }) {
  const { store } = useEditorEnv();
  const saving = useEditorSaving();
  const enclosedKept = useSelector(
    store,
    (state) => state.steps.at(-1)?.enclosedKept
  );
  const undo = (label: string) => (
    <ActionButton
      variant="secondary"
      disabled={saving}
      onClick={() => {
        store.setState((state) => goToStep(state, state.steps.length - 1));
      }}
    >
      {label}
    </ActionButton>
  );
  return (
    <>
      {leftover !== undefined && (
        <Notice
          tone="warning"
          title={describeLeftover(leftover)}
          action={
            enclosedKept === undefined
              ? undo(
                  leftover.rim
                    ? "Undo and raise the distance"
                    : "Undo and choose again"
                )
              : undefined
          }
        >
          {leftoverText(leftover)}
        </Notice>
      )}
      {enclosedKept !== undefined && (
        <Notice
          tone="data"
          title={`${enclosedKept} enclosed ${enclosedKept === 1 ? "area" : "areas"} kept`}
          action={undo("Undo and choose again")}
        >
          The background color is still inside the art.{" "}
          {enclosedKept === 1
            ? "Turn on Remove enclosed areas to clear it too."
            : "Remove enclosed areas clears them all. Eraser clears just one."}
        </Notice>
      )}
    </>
  );
}

function AppliedInspector({
  result,
  data,
  leftover,
}: {
  result: Candidate;
  data: BackgroundInspection | undefined;
  leftover: Leftover | undefined;
}) {
  const soft = data?.hasPartialAlpha === true;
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
              soft ? "warning" : undefined,
            ],
          ]}
        />
        {data?.hasVisiblePixels === false && (
          <Notice tone="danger" title="No visible content" role="alert">
            Every pixel became transparent. Undo and refine the sample.
          </Notice>
        )}
        <AppliedNotices leftover={leftover} />
      </InspectorSection>
      {(soft || leftover !== undefined) && (
        <InspectorActions>
          {leftover !== undefined && <OpenEraser />}
          {soft && <OpenAlpha label="Adjust alpha" />}
        </InspectorActions>
      )}
    </InspectorPanel>
  );
}

function describePieces(count: number) {
  return count === 1 ? "1 separate piece" : `${count} separate pieces`;
}

function draftStatus({
  problem,
  applying,
  applyError,
  previewError,
  pieceCount,
  enclosedKept,
  ready,
  valid,
}: {
  problem: SeparationProblem | undefined;
  applying: boolean;
  applyError: unknown;
  previewError: unknown;
  pieceCount: number | undefined;
  enclosedKept: number | undefined;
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
      title: problem?.title ?? "Background needs manual review",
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
  if (pieceCount !== undefined) {
    return {
      tone: "warning",
      title: "Separate pieces found",
      detail: `${describePieces(pieceCount)} highlighted in After`,
    };
  }
  if (ready && enclosedKept !== undefined) {
    return {
      tone: "warning",
      title: "Enclosed background stays",
      detail: `${enclosedKept} enclosed ${enclosedKept === 1 ? "area" : "areas"} highlighted in After`,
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
  problem,
  error,
  hasPreview,
  pieceCount,
  betterTolerance,
  removingPieces,
}: {
  problem: SeparationProblem | undefined;
  error: string | undefined;
  hasPreview: boolean;
  pieceCount: number | undefined;
  betterTolerance: number | undefined;
  removingPieces: boolean;
}) {
  if (problem !== undefined) {
    return (
      <Notice tone="warning" title="Review background separation" role="alert">
        {problem.detail}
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
  if (pieceCount !== undefined) {
    return (
      <Notice tone="warning" title="Review background separation" role="alert">
        {describePieces(pieceCount)} highlighted in After.
        {betterTolerance !== undefined &&
          ` Color distance ${betterTolerance} leaves fewer.`}
      </Notice>
    );
  }
  return (
    <Notice
      tone="data"
      title={hasPreview ? "Transparent background" : "Cutout preview"}
    >
      {removingPieces
        ? "The separate pieces will be removed too."
        : "Inspect the remaining edges and details before applying."}
    </Notice>
  );
}

function CutoutFrame({
  input,
  shown,
  opacity,
  afterCaption,
  status,
  inspector,
  onPick,
  pending,
  preview,
  attachOverlay,
  unapplied = false,
}: {
  onPick?: (hex: string) => void;
  /** The shown settings differ from every saved step. */
  unapplied?: boolean;
  attachOverlay?: AttachCanvasInteraction;
  preview?: { png: string; width: number; height: number };
  input: Candidate;
  shown: Candidate;
  opacity: string;
  pending?: PendingChange;
  afterCaption: string[];
  status: StageStatus;
  inspector: ReactNode;
}) {
  const { hd, store } = useEditorEnv();
  // The settings of an undone cutout are saved with it.
  const undone = useSelector(
    store,
    (state) => state.undone.at(-1)?.tool === "cutout"
  );
  useReportUnapplied("cutout", unapplied && !undone);
  const beforePng = useResultImage(input);
  const afterPng = useResultImage(shown);
  const label = useResultLabel(input);
  const beforeSrc = beforePng.data;
  const pick = useMemo(
    () =>
      beforeSrc === undefined || onPick === undefined
        ? undefined
        : pickColorInteraction(beforeSrc, input, (rgba) => {
            if (rgba[3] !== 0) {
              onPick(hexColor(rgba.slice(0, 3)));
            }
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
      ? {
          ...imagePane("After", shown, afterCaption, afterPng, hd),
          attachInteraction: attachOverlay,
        }
      : {
          role: "After" as const,
          caption: ["Chroma-key preview", "not applied", dims(preview)],
          canvasLabel: "Cutout preview",
          src: preview.png,
          width: preview.width,
          height: preview.height,
          identity: `cutout-preview-${input.resultId}`,
          pixelGrid: true,
          attachInteraction: attachOverlay,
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
      pending={pending}
    />
  );
}

interface Marked {
  width: number;
  indices: number[];
}

function useOverlay(data: Marked | null) {
  const attach = useCallback<AttachCanvasInteraction>(
    (canvas) => {
      canvas.dataset.editorCutoutOverlay = "true";
      return {
        draw: (ctx) => {
          if (data !== null) {
            drawPixelOutline(ctx, canvas, data.width, data.indices);
          }
        },
        disconnect: () => {
          delete canvas.dataset.editorCutoutOverlay;
        },
      };
    },
    [data]
  );
  return data === null ? undefined : attach;
}

function usePieceOverlay(png: string | undefined) {
  const { data } = usePixelStats(png, true);
  const marked = useMemo(() => {
    if (data === undefined) {
      return null;
    }
    const indices: number[] = [];
    for (const [index, alpha] of data.alpha.entries()) {
      if (alpha !== 0) {
        indices.push(index);
      }
    }
    return { width: data.width, indices };
  }, [data]);
  return useOverlay(marked);
}

/** Background pixels marked by the core, in row-major runs. */
function useMarkedOverlay(marks: Leftover["marks"] | undefined, width: number) {
  const marked = useMemo(
    () =>
      marks === undefined
        ? null
        : {
            width,
            indices: marks.flatMap(([first, length]) =>
              Array.from({ length }, (_, offset) => first + offset)
            ),
          },
    [marks, width]
  );
  return useOverlay(marked);
}

/** An earlier cutout left background. Its own settings can still clear it in
 * the session that made it; later only the original can be cut again. */
function LeftoverInspector({
  result,
  leftover,
}: {
  result: Candidate;
  leftover: Leftover;
}) {
  const { store } = useEditorEnv();
  const cutout = useSelector(store, (state) =>
    state.steps.findLastIndex((step) => step.tool === "cutout")
  );
  const editOriginal = useEditOriginal(result);
  const canRedo = cutout === -1 && editOriginal !== undefined;
  // One stray area is quick to erase; a whole edge is not.
  const redoFirst = canRedo && leftover.rim;
  const elsewhere = canRedo ? "original" : "eraser";
  return (
    <InspectorPanel
      title="Remove background"
      badge="partly removed"
      badgeTone="warning"
    >
      <InspectorSection rule="none">
        <Notice tone="warning" title={describeLeftover(leftover)}>
          {leftoverText(leftover, cutout === -1 ? elsewhere : "distance")}
        </Notice>
      </InspectorSection>
      <InspectorActions>
        <OpenEraser primary={cutout === -1 && !redoFirst} />
        {canRedo && (
          <ActionButton
            variant={redoFirst ? "default" : "secondary"}
            onClick={() => {
              editOriginal();
            }}
          >
            Edit original
          </ActionButton>
        )}
        {cutout !== -1 && (
          <ActionButton
            onClick={() => {
              store.setState((state) => goToStep(state, cutout));
            }}
          >
            Go back before Cutout
          </ActionButton>
        )}
      </InspectorActions>
    </InspectorPanel>
  );
}

function LeftoverCutout({
  input,
  opacity,
  leftover,
}: {
  input: Candidate;
  opacity: string;
  leftover: Leftover;
}) {
  const overlay = useMarkedOverlay(leftover?.marks, input.width);
  return (
    <CutoutFrame
      input={input}
      shown={input}
      opacity={opacity}
      afterCaption={["Current", "prepared", dims(input)]}
      attachOverlay={overlay}
      status={{
        tone: "warning",
        title: describeLeftover(leftover),
        detail: `In ${hexColor(leftover.color)} · highlighted in After`,
      }}
      inspector={<LeftoverInspector result={input} leftover={leftover} />}
    />
  );
}

function CutoutActions({
  enclosedAreas,
  applying,
  saving,
  ready,
  fetching,
  problem,
  pieceCount,
  betterTolerance,
  canRemovePieces,
  onReset,
  onOpenEraser,
  onColor,
  onTolerance,
  onRemovePieces,
  onRetry,
  onApply,
}: {
  enclosedAreas: ReactNode;
  applying: boolean;
  saving: boolean;
  ready: boolean;
  fetching: boolean;
  problem: SeparationProblem | undefined;
  pieceCount: number | undefined;
  betterTolerance: number | undefined;
  canRemovePieces: boolean;
  onReset: () => void;
  onOpenEraser: () => void;
  onColor: (color: string) => void;
  onTolerance: (tolerance: string) => void;
  onRemovePieces: () => void;
  onRetry: (() => void) | undefined;
  onApply: () => void;
}) {
  const distanceButton = (tolerance: number) => (
    <ActionButton
      disabled={saving}
      onClick={() => {
        onTolerance(String(tolerance));
      }}
    >
      Use distance {tolerance}
    </ActionButton>
  );
  const fix = problem?.fix;
  // Leftovers a better distance clears are not offered for removal yet.
  const canOfferPieces =
    problem === undefined &&
    pieceCount !== undefined &&
    betterTolerance === undefined;
  return (
    <InspectorActions>
      {pieceCount === undefined && enclosedAreas}
      <ActionButton variant="secondary" disabled={saving} onClick={onReset}>
        Reset
      </ActionButton>
      {fix === "eraser" && (
        <ActionButton onClick={onOpenEraser}>Open Eraser</ActionButton>
      )}
      {typeof fix === "object" &&
        "tolerance" in fix &&
        distanceButton(fix.tolerance)}
      {typeof fix === "object" && "color" in fix && (
        <ActionButton
          disabled={saving}
          onClick={() => {
            onColor(fix.color);
          }}
        >
          Use {fix.color}
        </ActionButton>
      )}
      {betterTolerance !== undefined && distanceButton(betterTolerance)}
      {canOfferPieces && (
        <ActionButton
          disabled={!canRemovePieces || fetching}
          onClick={onRemovePieces}
        >
          {pieceCount === 1
            ? "Remove this piece"
            : `Remove these ${pieceCount} pieces`}
        </ActionButton>
      )}
      {onRetry === undefined ? (
        <ActionButton
          variant={
            problem !== undefined || pieceCount !== undefined
              ? "secondary"
              : "default"
          }
          disabled={!ready}
          onClick={onApply}
        >
          {applying ? "Applying…" : "Apply cutout"}
        </ActionButton>
      ) : (
        <ActionButton disabled={fetching} onClick={onRetry}>
          Retry preview
        </ActionButton>
      )}
    </InspectorActions>
  );
}

/** What the artist agreed to remove besides the open background. */
interface Consent {
  removePieces: boolean;
  removeEnclosed: boolean;
  /** Keeps the enclosed-area control in place while its preview reloads. */
  enclosedCount?: number;
}
const NO_CONSENT: Consent = { removePieces: false, removeEnclosed: false };

function isChanged(
  { color, tolerance, removePieces, removeEnclosed }: CutoutDraft,
  sample: Rgb,
  suggested: number | undefined
) {
  return (
    removePieces ||
    removeEnclosed ||
    color.toUpperCase() !== hexColor(sample) ||
    tolerance !== String(suggested ?? 0)
  );
}

function useCutoutDraft(
  input: Candidate,
  sample: Rgb,
  suggested: number | undefined,
  reset: () => void
) {
  const [kept, setKept] = useToolSettings("cutout");
  const consent = useCreateStore(NO_CONSENT);
  const { removePieces, removeEnclosed, enclosedCount } = useSelector(consent);
  const tolerance = kept?.tolerance ?? String(suggested ?? 0);
  const before = useResultImage(input);
  const colorToCheck =
    kept?.resultId === input.resultId ? undefined : kept?.color;
  const stats = usePixelStats(
    colorToCheck === undefined ? undefined : before.data
  );
  const rgb = colorToCheck === undefined ? null : parseColor(colorToCheck);
  const colorReset =
    stats.data !== undefined &&
    (rgb === null ||
      !matchesOpaqueBorder(
        stats.data.pixels,
        rgb,
        parseTolerance(tolerance) ?? 0
      ));
  const chosenColor = colorReset ? undefined : kept?.color;
  const draft = {
    color: chosenColor ?? hexColor(sample),
    tolerance,
    removePieces,
    removeEnclosed,
  };
  /** Consent covers the shown settings, so a color reset becomes explicit. */
  const agree = (next: Partial<Consent>) => {
    if (colorReset) {
      setKept({ tolerance: kept?.tolerance, resultId: input.resultId });
    }
    consent.setState((state) => ({ ...state, ...next }));
    reset();
  };
  const pickSample = useCallback(
    (color: string) => {
      consent.setState(() => NO_CONSENT);
      setKept({ color, tolerance: kept?.tolerance, resultId: input.resultId });
      reset();
    },
    [consent, setKept, kept?.tolerance, input.resultId, reset]
  );
  return {
    draft,
    changed: isChanged(draft, sample, suggested),
    colorReset,
    enclosedCount,
    automaticTolerance:
      kept?.tolerance === undefined && suggested !== undefined,
    pickSample,
    changeTolerance: (value: string) => {
      consent.setState(() => NO_CONSENT);
      setKept({
        color: chosenColor,
        tolerance: value,
        resultId: input.resultId,
      });
      reset();
    },
    resetDraft: () => {
      setKept(undefined);
      consent.setState(() => NO_CONSENT);
      reset();
    },
    includePieces: () => {
      agree({ removePieces: true });
    },
    includeEnclosed: (include: boolean, count: number) => {
      agree({ removeEnclosed: include, enclosedCount: count });
    },
  };
}

/** Explains a refused cutout from the pixels of the image it was made from. */
function useSeparationProblem(
  ambiguous: boolean,
  input: Candidate,
  draft: CutoutDraft,
  sample: Rgb,
  suggested: number | undefined
) {
  const { editing, projectId } = useEditorEnv();
  const color = parseColor(draft.color);
  const distance = parseTolerance(draft.tolerance);
  const inspection = useQuery(
    editing.inspectBackground.queryOptions({
      input:
        ambiguous && color !== null
          ? { projectId, resultId: input.resultId, chromaKeyColor: color }
          : skipToken,
      networkMode: "always",
      retry: false,
    })
  );
  const edge = inspection.data?.edgeDistance;
  if (ambiguous && color !== null && distance !== null && edge === undefined) {
    return {
      title: "Background not separated",
      detail: inspection.isFetching
        ? "Checking the image edge…"
        : "The image edge could not be checked. Try another background color or use Eraser.",
    };
  }
  return ambiguous && color !== null && distance !== null && edge !== undefined
    ? separationProblem(edge, color, distance, sample, suggested)
    : undefined;
}

/** The suggested distance, when it improves on the one that left pieces. */
function improvedTolerance(
  draft: CutoutDraft,
  sample: Rgb,
  suggested: number | undefined
) {
  const rgb = parseColor(draft.color);
  const tolerance = parseTolerance(draft.tolerance);
  return suggested !== undefined &&
    tolerance !== null &&
    suggested > tolerance &&
    rgb !== null &&
    hexColor(rgb) === hexColor(sample)
    ? suggested
    : undefined;
}

/** What the preview found besides the open background, and its highlight. */
function useFindings(
  preview: BackgroundCutoutPreview | undefined,
  loading: boolean,
  draft: CutoutDraft,
  enclosedCount: number | undefined
) {
  const pieces = preview?.separatePieces;
  const enclosed = loading ? enclosedCount : preview?.enclosedAreasCount;
  const enclosedKept = draft.removeEnclosed ? undefined : enclosed;
  const pieceOverlay = usePieceOverlay(pieces?.png);
  const enclosedOverlay = useMarkedOverlay(
    enclosedKept === undefined || pieces !== undefined
      ? undefined
      : preview?.enclosedMarks,
    preview?.width ?? 0
  );
  return {
    pieceCount: pieces?.count,
    enclosed,
    enclosedKept,
    pieceOverlay,
    enclosedOverlay,
  };
}

/** The cutout preview covers the saved image, so Keep has to ask. */
function cutoutPending(
  previewing: boolean,
  change: { ready: boolean; apply: () => Promise<boolean> }
): PendingChange | undefined {
  return previewing
    ? { ...change, kind: "preview", label: "a cutout preview" }
    : undefined;
}

function DraftView({
  input,
  sample,
  suggested,
  opacity,
}: {
  input: Candidate;
  sample: Rgb;
  suggested: number | undefined;
  opacity: string;
}) {
  const { editing, projectId, store } = useEditorEnv();
  const queries = useQueryClient();
  const apply = useEditorSave(
    editing.applyBackground.mutationOptions({
      networkMode: "always",
      retry: false,
    }),
    (saved) => ({ tool: "cutout", label: "Cutout", result: saved.candidate }),
    () => {
      void queries.invalidateQueries({
        queryKey: editing.listBackgroundResults.queryOptions({
          input: { projectId },
        }).queryKey,
      });
    }
  );
  const {
    draft,
    changed,
    colorReset,
    enclosedCount,
    automaticTolerance,
    pickSample,
    changeTolerance,
    resetDraft,
    includePieces,
    includeEnclosed,
  } = useCutoutDraft(input, sample, suggested, apply.reset);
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
  const ambiguous = isAmbiguous(preview.error) || isAmbiguous(apply.error);
  const problem = useSeparationProblem(
    ambiguous,
    input,
    draft,
    sample,
    suggested
  );
  const { pieceCount, enclosed, enclosedKept, pieceOverlay, enclosedOverlay } =
    useFindings(preview.data, preview.isPending, draft, enclosedCount);
  const betterTolerance =
    pieceCount === undefined
      ? undefined
      : improvedTolerance(draft, sample, suggested);
  const ready =
    operation !== null &&
    preview.isSuccess &&
    !preview.isFetching &&
    !apply.saving &&
    !ambiguous &&
    pieceCount === undefined;
  const save = async () => {
    const saved =
      ready && (await didSave(async () => await apply.mutateAsync(operation)));
    if (saved && enclosedKept !== undefined) {
      store.setState((state) => noteEnclosedKept(state, enclosedKept));
    }
    return saved;
  };
  const error = apply.error ?? preview.error;
  const retryingPreview = preview.isError && !isAmbiguous(preview.error);
  return (
    <CutoutFrame
      input={input}
      shown={input}
      unapplied={changed}
      opacity={opacity}
      onPick={apply.saving ? undefined : pickSample}
      afterCaption={["Current", "not applied", dims(input)]}
      preview={ambiguous ? undefined : preview.data}
      pending={cutoutPending(preview.data !== undefined && !ambiguous, {
        ready,
        apply: save,
      })}
      attachOverlay={pieceOverlay ?? enclosedOverlay}
      status={draftStatus({
        problem,
        applying: apply.isPending,
        applyError: apply.error,
        previewError: preview.error,
        pieceCount,
        enclosedKept,
        ready,
        valid: operation !== null,
      })}
      inspector={
        <InspectorPanel title="Remove background" badge="local · chroma-key">
          <SampleSection
            draft={draft}
            disabled={apply.saving}
            colorReset={colorReset}
            onChange={pickSample}
          />
          <ToleranceSection
            draft={draft}
            disabled={apply.saving}
            automatic={automaticTolerance}
            onChange={changeTolerance}
          />
          <InspectorSection label="RESULT">
            <ResultNotice
              problem={problem}
              error={
                error === null
                  ? undefined
                  : backgroundErrorMessage(error, PREVIEW_UNAVAILABLE)
              }
              hasPreview={preview.isSuccess}
              pieceCount={pieceCount}
              betterTolerance={betterTolerance}
              removingPieces={draft.removePieces && preview.isSuccess}
            />
          </InspectorSection>
          <CutoutActions
            enclosedAreas={
              enclosed !== undefined && (
                <EnclosedAreas
                  count={enclosed}
                  checked={draft.removeEnclosed}
                  highlighted={enclosedOverlay !== undefined}
                  disabled={apply.saving}
                  onChange={(include) => {
                    includeEnclosed(include, enclosed);
                  }}
                />
              )
            }
            applying={apply.isPending}
            saving={apply.saving}
            ready={ready}
            fetching={preview.isFetching}
            problem={problem}
            pieceCount={pieceCount}
            betterTolerance={betterTolerance}
            canRemovePieces={pieceOverlay !== undefined}
            onColor={pickSample}
            onTolerance={changeTolerance}
            onReset={resetDraft}
            onOpenEraser={() => {
              store.setState((state) => selectTool(state, "eraser"));
            }}
            onRemovePieces={includePieces}
            onRetry={
              retryingPreview
                ? () => {
                    void preview.refetch();
                  }
                : undefined
            }
            onApply={() => {
              void save();
            }}
          />
        </InspectorPanel>
      }
    />
  );
}

/** The sample chroma-key starts from, when this image supports it. */
function chromaKeySample(data: BackgroundInspection | undefined, hd: boolean) {
  return !hd && data?.hasVisiblePixels === true ? data.sampleColor : undefined;
}

function cutoutAvailability(
  data: BackgroundInspection | undefined,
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
  if (
    data.exceedsProcessingLimit === true &&
    chromaKeySample(data, hd) !== undefined
  ) {
    return {
      tone: "warning",
      title: TOO_LARGE_TITLE,
      detail: TOO_LARGE_DETAIL,
    };
  }
  if (data.hasTransparency && !hd && !data.hasPartialAlpha) {
    return {
      tone: "success",
      title: "Already transparent",
      detail: "Its edges are clean, so there is nothing to cut.",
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
  return hd
    ? {
        tone: "muted",
        title: "Cutout is for pixel art",
        detail:
          "This is an HD image. Erase its background by hand, or import it again as Pixel art.",
      }
    : {
        tone: "warning",
        title: "No plain background found",
        detail:
          "Cutout removes one even background color. Use Eraser to clear this one by hand.",
      };
}

function UnavailableCutout({
  input,
  opacity,
  inspection,
}: {
  input: Candidate;
  opacity: string;
  inspection: UseQueryResult<BackgroundInspection>;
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
          {data?.hasTransparency === true &&
            // HD keeps its soft edges, so Alpha has nothing to offer there.
            !hd &&
            data.hasPartialAlpha &&
            data.hasVisiblePixels &&
            chromaKeySample(data, hd) === undefined && (
              <InspectorActions>
                <OpenAlpha label="Open Alpha" primary />
              </InspectorActions>
            )}
        </InspectorPanel>
      }
    />
  );
}

function AppliedCutout({
  input,
  applied,
  opacity,
}: {
  input: Candidate;
  applied: Candidate;
  opacity: string;
}) {
  const { editing, projectId, store } = useEditorEnv();
  const { data } = useQuery(
    editing.inspectBackground.queryOptions({
      input: { projectId, resultId: applied.resultId },
      retry: false,
      networkMode: "always",
    })
  );
  const chosen = useSelector(
    store,
    (state) => state.steps.at(-1)?.enclosedKept !== undefined
  );
  // Areas the preview showed were kept on purpose; anything else is news.
  const leftover =
    data?.leftover?.rim === true || !chosen ? data?.leftover : undefined;
  const overlay = useMarkedOverlay(leftover?.marks, applied.width);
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
      attachOverlay={overlay}
      status={{
        tone: "success",
        title: `Cutout applied · ${shortId("C", applied.resultId)}`,
        detail: `${dims(applied)} · new Candidate saved`,
      }}
      inspector={
        <AppliedInspector result={applied} data={data} leftover={leftover} />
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
    return <AppliedCutout input={input} applied={applied} opacity={opacity} />;
  }
  if (inspection.data?.leftover !== undefined) {
    return (
      <LeftoverCutout
        input={input}
        opacity={opacity}
        leftover={inspection.data.leftover}
      />
    );
  }
  if (inspection.data?.backgroundPrepared === true) {
    // An applied cutoff can still be changed.
    const soft =
      inspection.data.hasPartialAlpha ||
      inspection.data.hasPreservedPartialAlpha === true;
    return (
      <CutoutFrame
        input={input}
        shown={input}
        opacity={opacity}
        afterCaption={["Current", "prepared", dims(input)]}
        status={{
          tone: "success",
          title: "Background already removed",
          detail: soft ? "Adjust the cutoff in Alpha" : "Clean edges",
        }}
        inspector={<PreparedInspector soft={soft} />}
      />
    );
  }
  const { data } = inspection;
  const sample = chromaKeySample(data, env.hd);
  if (sample !== undefined && data?.exceedsProcessingLimit !== true) {
    return (
      <DraftView
        key={input.resultId}
        input={input}
        sample={sample}
        suggested={data?.suggestedTolerance}
        opacity={opacity}
      />
    );
  }
  return (
    <UnavailableCutout
      input={input}
      opacity={opacity}
      inspection={inspection}
    />
  );
}
