import {
  cleanupDraftWithinLimits,
  cleanupErrors,
  cleanupErrorSchema,
} from "@gameartcraft/contracts";
import type {
  Candidate,
  CleanupBrushStroke,
  CleanupClip,
  CleanupPoint,
  CleanupPreview,
} from "@gameartcraft/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@gameartcraft/ui/components/alert-dialog";
import { Button } from "@gameartcraft/ui/components/button";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/react-store";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";

import { ariaShortcut, saveShortcut } from "../../../../shortcuts";
import type { AttachCanvasInteraction } from "../../../image-viewer/canvas/grid-canvas";
import { connectCleanupStroke } from "../../canvas/cleanup-stroke";
import type { StageFrame } from "../../canvas/stage-canvas";
import { maxTargetEdge, selectTool } from "../../store/editor-store";
import { useLeaveRequest, useReportDraft } from "./draft-guard";
import {
  useEditorSave,
  useEditorCurrent,
  usePixelStats,
  useReadAgain,
  useResultImage,
} from "./editor-current";
import { dims, shortId, useEditorEnv, useResultLabel } from "./editor-env";
import { EditorFrame } from "./editor-frame";
import type { StagePane, StageStatus } from "./editor-frame";
import {
  ActionButton,
  Hint,
  InspectorActions,
  InspectorPanel,
  InspectorSection,
  Notice,
  Segmented,
} from "./inspector-kit";
import { scaledEarlier } from "./scaled-earlier";

import "./eraser-scale.css";

interface Draft {
  // Intent history includes gestures accepted while Rust verifies a prefix.
  strokes: CleanupBrushStroke[];
  // Strokes undone in this draft, newest last; a new stroke clears them.
  redo: CleanupBrushStroke[];
  preview: CleanupPreview | null;
  previewState: "idle" | "processing" | "failed";
  dragging: boolean;
  /** Which of the four brush sizes, smallest first. Absent is the default. */
  brush?: number;
  // The last gesture would have exceeded the draft limit and was not added.
  full: boolean;
  frame: StageFrame;
}

function errorCode(error: unknown) {
  return cleanupErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
}

function message(error: unknown) {
  const code = errorCode(error);
  return code.success
    ? cleanupErrors[code.data].message
    : "Could not complete the eraser step. Try again.";
}

/** The panel explains a damaged file, as it does in every tool. */
function inputMessage(error: unknown) {
  return errorCode(error).data === "ARTIFACT_UNAVAILABLE"
    ? "Result preview unavailable."
    : message(error);
}

/** One sprite pixel is the smallest brush: a whole block on a scaled sprite.
 * A high-resolution image gets proportional ones, fine enough for a detail
 * and wide enough to clear a stray part. */
function brushOptions(width: number, height: number, block: number) {
  const longest = Math.max(width, height) / block;
  if (longest <= maxTargetEdge) {
    const steps = longest > 64 ? [1, 2, 4, 8] : [1, 2, 3, 4];
    return steps.map((step) => String(step * block));
  }
  const unit = Math.min(16, Math.max(1, Math.round(longest / 256)));
  const steps = [1, 3, 8, 16].map((step) => step * unit);
  // The first size reaches a single pixel, also on a large image.
  return (unit === 1 ? steps : [1, ...steps]).map((step) =>
    String(step * block)
  );
}

/** Sprites start with the finest brush; on a large image that one is only a
 * few pixels wide, so work starts with a size that is easy to see. */
function chosenBrush(options: string[], brush: number | undefined) {
  const first = options.length - 4;
  const large = Number(options[first + 1]) > 2 * Number(options[first]);
  return options[brush ?? (large ? first + 2 : first)];
}

/** Side of one sprite pixel: the factor of a scaled image, else 1. */
function useSpritePixel(result: Candidate) {
  const { catalog, projectId, hd } = useEditorEnv();
  const record = useQuery(
    catalog.record.queryOptions({
      input: { projectId, resultId: result.resultId },
      networkMode: "always",
      retry: false,
    })
  );
  const scaled = record.data && scaledEarlier(record.data);
  return {
    block: hd ? 1 : (scaled?.factor ?? 1),
    pending: record.isPending,
  };
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function range(values: number[]) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  return low === high ? String(low) : `${low}–${high}`;
}

function pixels(count: number) {
  return `${count.toLocaleString("en-US")} px`;
}

/** Bresenham interpolation, as the core joins successive path points. */
function line(
  a: CleanupPoint,
  b: CleanupPoint,
  visit: (x: number, y: number) => void
) {
  let { x, y } = a;
  const dx = Math.abs(b.x - x);
  const dy = -Math.abs(b.y - y);
  const sx = x < b.x ? 1 : -1;
  const sy = y < b.y ? 1 : -1;
  let error = dx + dy;
  for (;;) {
    visit(x, y);
    if (x === b.x && y === b.y) {
      return;
    }
    const twice = error * 2;
    if (twice >= dy) {
      error += dy;
      x += sx;
    }
    if (twice <= dx) {
      error += dx;
      y += sy;
    }
  }
}

/** The core's clipped square stamp centred on a native pixel. */
function stampAt(x: number, y: number, size: number, bounds: CleanupClip) {
  const before = Math.floor(size / 2);
  return {
    left: Math.max(x - before, 0, bounds.left),
    top: Math.max(y - before, 0, bounds.top),
    right: Math.min(x + size - before, bounds.right),
    bottom: Math.min(y + size - before, bounds.bottom),
  };
}

type Stamp = ReturnType<typeof stampAt>;

/** Visit the stamp's pixels outside the previous stamp of the same path. */
function visitNew(
  stamp: Stamp,
  previous: Stamp | undefined,
  visit: (x: number, y: number) => void
) {
  for (let y = stamp.top; y < stamp.bottom; y += 1) {
    const old =
      previous !== undefined && y >= previous.top && y < previous.bottom
        ? previous
        : undefined;
    const gapStart =
      old === undefined ? stamp.right : Math.max(stamp.left, old.left);
    const gapEnd =
      old === undefined ? stamp.right : Math.min(stamp.right, old.right);
    for (let x = stamp.left; x < stamp.right; x += 1) {
      if (x < gapStart || x >= gapEnd) {
        visit(x, y);
      }
    }
  }
}

/** Pixels each stroke turns transparent, in draft order: visible in the
 * input, not cleared by an earlier stroke and covered by this stroke's
 * footprint. The footprint mirrors the core rasterizer (Bresenham path,
 * clipped square stamps), so the counts are exact display data; the core
 * still owns every saved pixel. */
function erasedCounts(
  alpha: Uint8Array,
  size: { width: number; height: number },
  strokes: readonly CleanupBrushStroke[]
) {
  const { width, height } = size;
  if (strokes.length === 0) {
    return [];
  }
  const cleared = alpha.map((value) => (value === 0 ? 1 : 0));
  const full = { left: 0, top: 0, right: width, bottom: height };
  return strokes.map((stroke) => {
    let count = 0;
    const erase = (x: number, y: number) => {
      const index = y * width + x;
      if (cleared[index] === 0) {
        cleared[index] = 1;
        count += 1;
      }
    };
    const bounds = stroke.clip ?? full;
    for (const path of stroke.paths) {
      let previous: Stamp | undefined;
      const stamp = (x: number, y: number) => {
        const next = stampAt(x, y, stroke.size, bounds);
        visitNew(next, previous, erase);
        previous = next;
      };
      const [first] = path;
      if (first !== undefined) {
        stamp(first.x, first.y);
      }
      for (let index = 1; index < path.length; index += 1) {
        const [a, b] = [path[index - 1], path[index]];
        if (a !== undefined && b !== undefined) {
          line(a, b, stamp);
        }
      }
    }
    return count;
  });
}

interface ErasedPixels {
  /** Per draft stroke, in draft order. */
  strokes: number[];
  total: number;
  /** Pixels the next Redo would erase again, i.e. those Undo restored. */
  restored?: number;
}

function summarizeErased(
  alpha: Uint8Array,
  size: { width: number; height: number },
  strokes: CleanupBrushStroke[],
  redoNext: CleanupBrushStroke | undefined
): ErasedPixels {
  const counts = erasedCounts(
    alpha,
    size,
    redoNext === undefined ? strokes : [...strokes, redoNext]
  );
  const own = counts.slice(0, strokes.length);
  return {
    strokes: own,
    total: own.reduce((sum, count) => sum + count, 0),
    restored: redoNext === undefined ? undefined : counts.at(-1),
  };
}

/** Alpha of the eraser input; undefined until it is decoded at its native
 * size. */
function useInputAlpha(inputPng: string | undefined, result: Candidate) {
  const { hd } = useEditorEnv();
  const stats = usePixelStats(inputPng, hd);
  return stats.data?.width === result.width &&
    stats.data.height === result.height
    ? stats.data.alpha
    : undefined;
}

function useErasedPixels(
  alpha: Uint8Array | undefined,
  { width, height }: Candidate,
  strokes: CleanupBrushStroke[],
  redoNext: CleanupBrushStroke | undefined
): ErasedPixels | undefined {
  return useMemo(
    () =>
      alpha === undefined
        ? undefined
        : summarizeErased(alpha, { width, height }, strokes, redoNext),
    [alpha, width, height, strokes, redoNext]
  );
}

function strokeBounds(stroke: CleanupBrushStroke) {
  const points = stroke.paths.flat();
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return `x ${range(xs)} · y ${range(ys)}`;
}

function useVerification(
  draft: Store<Draft>,
  projectId: string,
  resultId: string
) {
  const { editing } = useEditorEnv();
  const { strokes, preview, previewState } = useSelector(draft);
  const pending = strokes.length > (preview?.strokeCount ?? 0);
  const mutation = useMutation(
    editing.previewCleanup.mutationOptions({
      networkMode: "always",
      // The Store owns the last verified frame; don't retain obsolete PNGs.
      gcTime: 0,
      onSuccess: (result, input) => {
        // A reply verifies only its submitted prefix, never replaces newer intent.
        draft.setState((previous) =>
          result.strokeCount === input.strokes.length
            ? { ...previous, preview: result, previewState: "idle" }
            : { ...previous, previewState: "failed" }
        );
      },
      onError: () => {
        draft.setState((previous) => ({ ...previous, previewState: "failed" }));
      },
    })
  );
  const { mutate: verify } = mutation;
  // Serialize verification and coalesce gestures entered in flight into the
  // next immutable prefix; the Store lock prevents double dispatch.
  useEffect(() => {
    if (!pending || previewState !== "idle") {
      return;
    }
    const state = draft.get();
    if (
      state.previewState !== "idle" ||
      state.strokes.length === (state.preview?.strokeCount ?? 0)
    ) {
      return;
    }
    draft.setState((previous) => ({ ...previous, previewState: "processing" }));
    verify({ projectId, resultId, strokes: state.strokes });
  }, [draft, pending, previewState, verify, projectId, resultId]);
  return mutation;
}

function StrokeList({
  draft,
  erased,
}: {
  draft: Store<Draft>;
  erased: ErasedPixels | undefined;
}) {
  const strokes = useSelector(draft, (state) => state.strokes);
  const verified = useSelector(
    draft,
    (state) => state.preview?.strokeCount ?? 0
  );
  if (strokes.length === 0) {
    return <Hint>No strokes yet. Drag on the image to erase.</Hint>;
  }
  // Newest first; the newest stroke is the one Undo removes.
  const rows = strokes.map((stroke, index) => ({ stroke, index })).toReversed();
  return (
    <ol className="editor-eraser-strokes" aria-label="Draft strokes">
      {rows.map(({ stroke, index }) => {
        const count = erased?.strokes[index];
        return (
          // Strokes are an append-only prefix; the index is their identity.
          <li
            key={index}
            data-latest={index === strokes.length - 1}
            data-pending={index >= verified}
          >
            <span className="editor-eraser-stroke-dot" aria-hidden="true" />
            <span className="editor-eraser-stroke-name">
              Stroke {index + 1} · {strokeBounds(stroke)}
            </span>
            {count !== undefined && (
              <span className="editor-eraser-stroke-size">{pixels(count)}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function FailureNotice({
  draft,
  error,
  onRetry,
}: {
  draft: Store<Draft>;
  error: unknown;
  onRetry: () => void;
}) {
  const failed = useSelector(draft, (state) => state.previewState === "failed");
  const dragging = useSelector(draft, (state) => state.dragging);
  const unverified = useSelector(
    draft,
    (state) => state.strokes.length - (state.preview?.strokeCount ?? 0)
  );
  if (!failed) {
    return error === null ? null : (
      <Notice tone="danger" title="Eraser step failed" role="alert">
        {message(error)}
      </Notice>
    );
  }
  return (
    <Notice tone="danger" title="Preview not verified" role="alert">
      {message(error)} {plural(unverified, "unverified stroke")} retained; the
      last verified result is shown.
      <span className="editor-eraser-recovery">
        {/* The same strokes can never fit the processing budget. */}
        {errorCode(error).data !== "PROCESSING_LIMIT" && (
          <Button
            size="sm"
            variant="secondary"
            disabled={dragging}
            onClick={onRetry}
          >
            Retry preview
          </Button>
        )}
        <Button
          size="sm"
          variant="secondary"
          disabled={dragging}
          onClick={() => {
            draft.setState((previous) => ({
              ...previous,
              strokes: previous.strokes.slice(
                0,
                previous.preview?.strokeCount ?? 0
              ),
              previewState: "idle",
            }));
          }}
        >
          Discard unverified strokes
        </Button>
      </span>
    </Notice>
  );
}

type EditorEnv = ReturnType<typeof useEditorEnv>;
interface Identity {
  projectId: string;
  resultId: string;
}

function useEraserMutations(draft: Store<Draft>) {
  const { editing, store, onBack } = useEditorEnv();
  const undo = useMutation(
    editing.undoCleanup.mutationOptions({
      networkMode: "always",
      gcTime: 0,
      onSuccess: (undone) => {
        draft.setState((previous) => ({
          ...previous,
          strokes: previous.strokes.slice(0, undone.strokeCount),
          redo: [
            ...previous.redo,
            ...previous.strokes.slice(undone.strokeCount).toReversed(),
          ],
          preview: undone,
          full: false,
        }));
      },
    })
  );
  const apply = useEditorSave(
    editing.applyCleanup.mutationOptions({ networkMode: "always", gcTime: 0 }),
    (saved, variables) => ({
      tool: "eraser",
      label: `${plural(variables.input.strokes.length, "stroke")} erased`,
      result: saved,
    }),
    () => {
      if (store.get().leaveRequested === true) {
        store.setState((state) => ({ ...state, leaveRequested: false }));
        onBack();
      }
    }
  );
  return { undo, apply };
}

function addStroke(previous: Draft, stroke: CleanupBrushStroke): Draft {
  const next = [...previous.strokes, stroke];
  return cleanupDraftWithinLimits(next)
    ? { ...previous, strokes: next, redo: [], full: false }
    : { ...previous, full: true };
}

function pendingStrokes(current: Draft, frameVersion: number) {
  // Pending marks stay visible over the prefix decoded in the canvas.
  const end =
    current.previewState === "failed"
      ? (current.preview?.strokeCount ?? 0)
      : current.strokes.length;
  return current.strokes.slice(frameVersion, end);
}

function useStrokeCanvas(
  draft: Store<Draft>,
  size: { width: number; height: number },
  block: number,
  /** Whether a finished stroke changes any pixel of the draft. */
  erases: (strokes: CleanupBrushStroke[]) => boolean,
  resets: { undo: () => void; apply: () => void }
) {
  const { width, height } = size;
  const changes = useRef(erases);
  useLayoutEffect(() => {
    changes.current = erases;
  });
  const { undo: resetUndo, apply: resetApply } = resets;
  const attach = useCallback(
    (canvas: HTMLCanvasElement, redraw: () => void) => {
      const interaction = connectCleanupStroke(
        canvas,
        width,
        height,
        () =>
          Number(
            chosenBrush(brushOptions(width, height, block), draft.get().brush)
          ),
        block,
        (stroke) => {
          // A stroke over clear pixels only would be an empty Undo step.
          if (!changes.current([...draft.get().strokes, stroke])) {
            return;
          }
          resetUndo();
          resetApply();
          draft.setState((previous) => addStroke(previous, stroke));
        },
        (frameVersion) => pendingStrokes(draft.get(), frameVersion),
        (active) => {
          draft.setState((previous) => ({ ...previous, dragging: active }));
        },
        redraw
      );
      // The canvas callback ref calls disconnect on detach.
      // react-doctor-disable-next-line effect-needs-cleanup
      const subscription = draft.subscribe(redraw);
      return {
        draw: interaction.draw,
        disconnect: () => {
          subscription.unsubscribe();
          interaction.disconnect();
        },
      };
    },
    [width, height, block, draft, resetUndo, resetApply]
  );
  const onFrame = useCallback(
    (frame: StageFrame) => {
      draft.setState((previous) => ({ ...previous, frame }));
    },
    [draft]
  );
  return { attach, onFrame };
}

/** The image needs Grid before its pixels can be erased. */
function needsPreparation(error: unknown) {
  return errorCode(error).data === "PREPARATION_REQUIRED";
}

function eraserStatus({
  applying,
  failed,
  strokes,
  pending,
  redo,
  erased,
  input,
}: {
  applying: boolean;
  failed: boolean;
  strokes: number;
  pending: number;
  redo: number;
  erased: number | undefined;
  input: { ready: boolean; error: unknown };
}): StageStatus {
  if (input.error !== null) {
    const unprepared = needsPreparation(input.error);
    return {
      tone: unprepared ? "warning" : "danger",
      title: unprepared ? "Set the size first" : "Eraser unavailable",
      detail: message(input.error),
    };
  }
  if (!input.ready) {
    return {
      tone: "muted",
      title: "Opening the eraser…",
      detail: "Reading the saved image",
    };
  }
  const summary = [
    plural(strokes, "stroke"),
    ...(erased === undefined ? [] : [`${pixels(erased)} erased`]),
  ].join(" · ");
  if (applying) {
    return {
      tone: "data",
      title: "Saving Candidate…",
      detail: "Verifying the saved PNG",
    };
  }
  if (failed) {
    return {
      tone: "danger",
      title: "Preview not verified",
      detail: plural(pending, "unverified stroke"),
    };
  }
  if (strokes > 0) {
    let detail = `Undo · Stroke ${strokes}`;
    if (pending > 0) {
      detail = "Verifying stroke…";
    } else if (redo > 0) {
      detail = `${detail}  /  Redo · Stroke ${strokes + 1}`;
    }
    return { tone: "warning", title: `Draft · ${summary}`, detail };
  }
  return {
    tone: "success",
    title: "Eraser ready",
    detail: "Drag on the image to erase",
  };
}

/** Strokes come first; without any, the frame steps through saved results. */
function strokeHistory(
  { strokes, redo, previewState }: Draft,
  busy: boolean,
  run: { undo: () => void; redo: () => void }
): Pick<StageStatus, "undo" | "redo"> {
  if (strokes.length + redo.length === 0) {
    return {};
  }
  return {
    undo: {
      label: "Undo stroke",
      disabled: busy || strokes.length === 0,
      handleClick: run.undo,
    },
    redo: {
      label: "Redo stroke",
      disabled: busy || previewState === "failed" || redo.length === 0,
      handleClick: run.redo,
    },
  };
}

function eraserBeforePane(
  before: ReturnType<typeof useResultImage>,
  result: Candidate,
  hd: boolean,
  resultLabel: string
): StagePane | undefined {
  if (!before.isSuccess) {
    return undefined;
  }
  return {
    role: "Before",
    caption: [resultLabel, dims(result)],
    canvasLabel: `${resultLabel} before erasing`,
    src: before.data,
    width: result.width,
    height: result.height,
    identity: `${result.resultId}-before`,
    smooth: hd,
    pixelGrid: !hd,
  };
}

/** The raw image stays visible while the eraser waits for Grid. */
function unpreparedPane(
  before: ReturnType<typeof useResultImage>,
  result: Candidate,
  resultLabel: string
): StagePane {
  const pane = eraserBeforePane(before, result, false, resultLabel);
  return pane === undefined
    ? { role: "After", caption: [dims(result)], message: "Reading image…" }
    : { ...pane, role: "After", canvasLabel: "Image without a pixel grid" };
}

function eraserAfterPane({
  unprepared,
  before,
  current,
  initial,
  result,
  strokes,
  env,
  canvas,
  resultLabel,
}: {
  unprepared: boolean;
  before: ReturnType<typeof useResultImage>;
  current: CleanupPreview | null;
  initial: { isError: boolean; error: unknown };
  result: Candidate;
  strokes: number;
  env: EditorEnv;
  resultLabel: string;
  canvas: {
    attach: AttachCanvasInteraction;
    onFrame: (frame: StageFrame) => void;
    interactive: boolean;
  };
}): StagePane {
  if (unprepared) {
    return unpreparedPane(before, result, resultLabel);
  }
  if (current === null) {
    return {
      role: "After",
      caption: ["Draft", dims(result)],
      message: initial.isError
        ? inputMessage(initial.error)
        : "Reading eraser input…",
      alert: initial.isError,
    };
  }
  return {
    role: "After",
    caption: [strokes > 0 ? "Draft" : resultLabel, dims(result)],
    tail: strokes > 0 ? [plural(strokes, "stroke")] : [],
    canvasLabel: "Eraser draft canvas",
    src: current.png,
    width: current.width,
    height: current.height,
    identity: result.resultId,
    frameVersion: current.strokeCount,
    smooth: env.hd,
    pixelGrid: !env.hd,
    attachInteraction: canvas.attach,
    interactive: canvas.interactive,
    onFrame: canvas.onFrame,
  };
}

function brushOption(size: string, index: number) {
  return [
    size,
    <>
      {/* The glyph grows with the brush step; the label is the actual size. */}
      <span className="editor-eraser-glyph-slot" aria-hidden="true">
        <span
          className="editor-eraser-glyph"
          style={{ width: (index + 1) * 4, height: (index + 1) * 4 }}
        />
      </span>
      {size} px
    </>,
  ] as const;
}

function DraftSummary({
  strokes,
  erased,
}: {
  strokes: number;
  erased: number | undefined;
}) {
  const count = plural(strokes, "stroke");
  // The stroke count keeps its own text node: "N strokes" stays findable.
  return strokes > 0 && erased !== undefined ? (
    <>
      <span>{count}</span> · <span>{pixels(erased)}</span>
    </>
  ) : (
    count
  );
}

function EraserInspector({
  draft,
  options,
  disabled,
  error,
  erased,
  resetVerify,
}: {
  draft: Store<Draft>;
  options: string[];
  disabled: boolean;
  error: unknown;
  erased: ErasedPixels | undefined;
  resetVerify: () => void;
}) {
  const { strokes, redo, brush, full } = useSelector(draft);
  const restored = erased?.restored;
  return (
    <InspectorPanel title="Eraser" badge="to full transparency">
      <InspectorSection label="BRUSH · SQUARE" rule="none">
        <Segmented
          label="Brush size"
          value={chosenBrush(options, brush)}
          options={options.map(brushOption)}
          disabled={disabled}
          onChange={(size) => {
            draft.setState((previous) => ({
              ...previous,
              brush: Math.max(0, options.indexOf(size)),
            }));
          }}
        />
      </InspectorSection>
      <InspectorSection
        label="THIS DRAFT"
        aside={<DraftSummary strokes={strokes.length} erased={erased?.total} />}
      >
        <StrokeList draft={draft} erased={erased} />
        {redo.length > 0 && (
          <Notice tone="success" title={`Stroke ${strokes.length + 1} undone`}>
            {restored === undefined
              ? ""
              : `${restored.toLocaleString("en-US")} ${restored === 1 ? "pixel" : "pixels"} restored. `}
            Redo is available.
          </Notice>
        )}
        {full && (
          <Notice tone="warning" title="Draft limit reached" role="alert">
            {cleanupErrors.PROCESSING_LIMIT.message} The last stroke was not
            added. Save the draft and continue from the new Candidate.
          </Notice>
        )}
        <FailureNotice
          draft={draft}
          error={error}
          onRetry={() => {
            resetVerify();
            draft.setState((previous) => ({
              ...previous,
              previewState: "idle",
            }));
          }}
        />
      </InspectorSection>
    </InspectorPanel>
  );
}

function EraserUnavailable({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  const { store, hd } = useEditorEnv();
  const code = errorCode(error).data;
  // Only another size helps here; Grid cannot read a damaged image either.
  const unprepared = needsPreparation(error);
  const needsGrid = unprepared || (!hd && code === "PROCESSING_LIMIT");
  return (
    <InspectorPanel title="Eraser">
      <InspectorSection rule="none">
        <Notice
          tone={unprepared ? "warning" : "danger"}
          title={unprepared ? "Set the size first" : "Eraser unavailable"}
          role="alert"
        >
          {message(error)}
        </Notice>
      </InspectorSection>
      <InspectorActions>
        {!unprepared && (
          <ActionButton
            variant={needsGrid ? "secondary" : "default"}
            onClick={onRetry}
          >
            Try again
          </ActionButton>
        )}
        {needsGrid && (
          <ActionButton
            onClick={() => {
              store.setState((state) => selectTool(state, "grid"));
            }}
          >
            Open Grid
          </ActionButton>
        )}
      </InspectorActions>
    </InspectorPanel>
  );
}

function currentPreview(
  preview: CleanupPreview | null,
  initial: {
    isFetchedAfterMount: boolean;
    isSuccess: boolean;
    data?: CleanupPreview;
  }
) {
  if (preview !== null) {
    return preview;
  }
  return initial.isFetchedAfterMount && initial.isSuccess
    ? (initial.data ?? null)
    : null;
}

function canSavePreview(
  current: CleanupPreview | null,
  state: Draft,
  appliedSha256: string | undefined,
  busy: boolean
) {
  return (
    current !== null &&
    !busy &&
    state.frame.status === "ready" &&
    state.frame.frameVersion === current.strokeCount &&
    state.strokes.length > 0 &&
    appliedSha256 !== current.sha256
  );
}

function firstError(...steps: { error: unknown }[]) {
  return steps.find(({ error }) => error !== null)?.error ?? null;
}

function verifiedCount(preview: CleanupPreview | null) {
  return preview?.strokeCount ?? 0;
}

function draftChip(strokes: number) {
  return strokes > 0
    ? { title: `Draft · ${plural(strokes, "stroke")}`, detail: "unsaved" }
    : undefined;
}

function eraserTrueSize(
  current: CleanupPreview | null,
  strokes: number,
  result: Candidate,
  hd: boolean
) {
  return current === null
    ? undefined
    : {
        label: `${strokes > 0 ? "Draft" : "After"} · ${dims(result)}`,
        src: current.png,
        width: current.width,
        height: current.height,
        smooth: hd,
      };
}

function renderEraserActions({
  strokes,
  disabled,
  canSave,
  onDiscard,
  onSave,
}: {
  strokes: number;
  disabled: boolean;
  canSave: boolean;
  onDiscard: () => void;
  onSave: () => void;
}) {
  return strokes === 0 ? undefined : (
    <>
      <ActionButton variant="secondary" disabled={disabled} onClick={onDiscard}>
        Discard draft
      </ActionButton>
      <ActionButton
        aria-keyshortcuts={ariaShortcut(saveShortcut)}
        disabled={!canSave}
        onClick={onSave}
      >
        Save as new Candidate
      </ActionButton>
    </>
  );
}

function LeaveEraserDraft({
  result,
  strokes,
  erased,
  locked,
  saving,
  applying,
  failed,
  canSave,
  onSave,
}: {
  result: Candidate;
  strokes: number;
  erased?: number;
  locked: boolean;
  saving: boolean;
  applying: boolean;
  failed: boolean;
  canSave: boolean;
  onSave: () => void;
}) {
  const { store, onBack } = useEditorEnv();
  useReportDraft("eraser", strokes > 0);
  const requested = useLeaveRequest("eraser");
  const dismiss = useEditorEnv().cancelLeave;
  const handleLeave = () => {
    onBack();
  };
  const label = useResultLabel(result);
  return (
    <AlertDialog
      open={requested && strokes > 0}
      onOpenChange={(open, event) => {
        if (!open && saving) {
          event.cancel();
        } else if (!open) {
          dismiss();
        }
      }}
    >
      <AlertDialogContent className="w-[480px]">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {store.get().nextTool
              ? "Save before switching tools?"
              : "Leave without saving?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {store.get().nextTool &&
              "The next tool starts from the saved image. "}
            The draft on {label} ({plural(strokes, "stroke")}
            {erased === undefined ? "" : `, ${erased} px erased`}) is unsaved.{" "}
            {shortId("SRC", result.sourceId)} and {label} stay unchanged.
          </AlertDialogDescription>
          {failed && (
            <p className="text-workbench-danger-soft" role="alert">
              Could not save the draft. Your strokes are still available.
            </p>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter className="grid grid-cols-[112px_118px_minmax(0,1fr)]">
          <AlertDialogCancel className="min-w-0 px-2" disabled={saving}>
            Keep editing
          </AlertDialogCancel>
          <AlertDialogAction
            className="min-w-0 px-2"
            disabled={locked}
            onClick={handleLeave}
          >
            Discard draft
          </AlertDialogAction>
          <AlertDialogAction
            className="min-w-0 px-2"
            variant="default"
            disabled={!canSave}
            aria-busy={applying}
            onClick={onSave}
          >
            {applying ? "Saving…" : "Save as new Candidate"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function EraserTool() {
  const env = useEditorEnv();
  const { projectId } = env;
  const { result } = useEditorCurrent();
  const resultLabel = useResultLabel(result);
  const session = useId();
  const readOnly = useSelector(env.store, (state) => state.readOnly);
  const { block, pending: measuring } = useSpritePixel(result);
  const options = brushOptions(result.width, result.height, block);
  const draft = useCreateStore<Draft>({
    strokes: [],
    redo: [],
    preview: null,
    previewState: "idle",
    dragging: false,
    full: false,
    frame: { status: "loading" },
  });
  const state = useSelector(draft);
  const { strokes, redo, preview, previewState, dragging, brush } = state;
  const identity: Identity = { projectId, resultId: result.resultId };
  const initialOptions = env.editing.previewCleanup.queryOptions({
    input: { ...identity, strokes: [] },
    networkMode: "always",
    retry: false,
    gcTime: 0,
    refetchOnMount: "always",
  });
  const initial = useQuery({
    ...initialOptions,
    queryKey: [...initialOptions.queryKey, session],
  });
  const readAgain = useReadAgain();
  const before = useResultImage(result);
  const verification = useVerification(draft, projectId, result.resultId);
  const { reset: resetVerify } = verification;
  const { undo, apply } = useEraserMutations(draft);
  const { reset: resetUndo } = undo;
  const { reset: resetApply } = apply;
  const alpha = useInputAlpha(
    initial.isSuccess ? initial.data.png : undefined,
    result
  );
  const { attach, onFrame } = useStrokeCanvas(
    draft,
    result,
    block,
    (next) =>
      alpha === undefined || erasedCounts(alpha, result, next).at(-1) !== 0,
    { undo: resetUndo, apply: resetApply }
  );
  const current = currentPreview(preview, initial);
  const erased = useErasedPixels(alpha, result, strokes, redo.at(-1));
  const pending = strokes.length - verifiedCount(preview);
  const failed = previewState === "failed";
  const locked = undo.isPending || apply.saving;
  const busy = locked || dragging || pending > 0;
  const canSave = canSavePreview(current, state, apply.data?.sha256, busy);
  const inputError = current === null ? initial.error : null;
  const inspector =
    inputError === null ? (
      <EraserInspector
        draft={draft}
        options={options}
        disabled={readOnly || locked || dragging || current === null}
        error={firstError(verification, undo, apply)}
        erased={erased}
        resetVerify={resetVerify}
      />
    ) : (
      <EraserUnavailable
        error={inputError}
        onRetry={() => {
          void readAgain(initial.refetch);
        }}
      />
    );

  const undoStroke = () => {
    resetVerify();
    resetApply();
    undo.mutate({ ...identity, strokes });
  };
  const redoStroke = () => {
    const next = redo.at(-1);
    if (next === undefined) {
      return;
    }
    resetVerify();
    resetApply();
    draft.setState((previous) => ({
      ...previous,
      strokes: [...previous.strokes, next],
      redo: previous.redo.slice(0, -1),
      full: false,
    }));
  };
  const unprepared = needsPreparation(inputError);
  const status: StageStatus = {
    ...eraserStatus({
      applying: apply.isPending,
      failed,
      strokes: strokes.length,
      pending,
      redo: redo.length,
      erased: erased?.total,
      input: { ready: current !== null, error: inputError },
    }),
    ...strokeHistory(state, busy, { undo: undoStroke, redo: redoStroke }),
  };

  const handleSave = () => {
    if (!canSave || current === null) {
      return;
    }
    resetVerify();
    resetUndo();
    apply.mutate({
      input: { ...identity, strokes },
      expectedSha256: current.sha256,
    });
  };
  const handleDiscard = () => {
    resetVerify();
    resetUndo();
    resetApply();
    draft.setState((previous) => ({
      ...previous,
      strokes: [],
      redo: [],
      preview: null,
      previewState: "idle",
      full: false,
    }));
  };
  const actions = renderEraserActions({
    strokes: strokes.length,
    disabled: locked || dragging,
    canSave,
    onDiscard: handleDiscard,
    onSave: handleSave,
  });

  return (
    <>
      <LeaveEraserDraft
        result={result}
        strokes={strokes.length}
        erased={erased?.total}
        locked={locked || dragging}
        saving={apply.saving}
        applying={apply.isPending}
        failed={apply.isError}
        canSave={canSave}
        onSave={handleSave}
      />
      <EditorFrame
        tool="eraser"
        loading={current === null && inputError === null}
        status={status}
        before={eraserBeforePane(before, result, env.hd, resultLabel)}
        after={eraserAfterPane({
          unprepared,
          before,
          current,
          initial,
          result,
          strokes: strokes.length,
          env,
          resultLabel,
          canvas: {
            attach,
            onFrame,
            interactive: !readOnly && !locked && !failed && !measuring,
          },
        })}
        dockHint={`${chosenBrush(options, brush)} px`}
        draft={draftChip(strokes.length)}
        actions={actions}
        inspector={inspector}
        trueSize={eraserTrueSize(current, strokes.length, result, env.hd)}
      />
    </>
  );
}
