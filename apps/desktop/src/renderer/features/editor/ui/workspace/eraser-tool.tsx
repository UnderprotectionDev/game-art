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
import { useCallback, useEffect, useId, useMemo } from "react";

import type { AttachCanvasInteraction } from "../../../image-viewer/canvas/grid-canvas";
import { connectCleanupStroke } from "../../canvas/cleanup-stroke";
import type { StageFrame } from "../../canvas/stage-canvas";
import { useLeaveRequest, useReportDraft } from "./draft-guard";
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
  Hint,
  InspectorPanel,
  InspectorSection,
  Notice,
  Segmented,
} from "./inspector-kit";
import { needsGrid, PrepareGrid, prepareGridTitle } from "./prepare-grid";

import "./eraser-scale.css";

interface Draft {
  // Intent history includes gestures accepted while Rust verifies a prefix.
  strokes: CleanupBrushStroke[];
  // Strokes undone in this draft, newest last; a new stroke clears them.
  redo: CleanupBrushStroke[];
  preview: CleanupPreview | null;
  previewState: "idle" | "processing" | "failed";
  dragging: boolean;
  brush: string;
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

/** Single-pixel precision for sprites; a proportional footprint on a
 * high-resolution image so one stroke is not 1/1254 of the width. */
function brushUnit(width: number, height: number) {
  const longest = Math.max(width, height);
  return longest <= 64 ? 1 : Math.min(64, Math.round(longest / 32));
}

function brushOptions(width: number, height: number) {
  const unit = brushUnit(width, height);
  const sizes = [1, 2, 3, 4].map((step) => String(step * unit));
  return unit === 1 ? sizes : ["1", ...sizes];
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

/** Erased-pixel counts from the decoded eraser input; undefined until the
 * input is decoded at its native size. */
function useErasedPixels(
  inputPng: string | undefined,
  result: Candidate,
  strokes: CleanupBrushStroke[],
  redoNext: CleanupBrushStroke | undefined
): ErasedPixels | undefined {
  const { hd } = useEditorEnv();
  const stats = usePixelStats(inputPng, hd);
  const { width, height } = result;
  const alpha =
    stats.data?.width === width && stats.data.height === height
      ? stats.data.alpha
      : undefined;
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
  resets: { undo: () => void; apply: () => void }
) {
  const { width, height } = size;
  const { undo: resetUndo, apply: resetApply } = resets;
  const attach = useCallback(
    (canvas: HTMLCanvasElement, redraw: () => void) => {
      const interaction = connectCleanupStroke(
        canvas,
        width,
        height,
        () => Number(draft.get().brush),
        (stroke) => {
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
    [width, height, draft, resetUndo, resetApply]
  );
  const onFrame = useCallback(
    (frame: StageFrame) => {
      draft.setState((previous) => ({ ...previous, frame }));
    },
    [draft]
  );
  return { attach, onFrame };
}

function eraserStatus({
  unprepared,
  applying,
  failed,
  strokes,
  pending,
  redo,
  erased,
  online,
}: {
  unprepared: boolean;
  applying: boolean;
  failed: boolean;
  strokes: number;
  pending: number;
  redo: number;
  erased: number | undefined;
  online: boolean;
}): StageStatus {
  if (unprepared) {
    return {
      tone: "warning",
      title: prepareGridTitle,
      detail: "The eraser works on finished pixels",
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
  if (strokes > 0 && !online) {
    return {
      tone: "warning",
      title: "Offline · local draft still available",
      detail: `${summary} · Undo Stroke ${strokes}`,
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
    title: "Eraser ready · drag on the image",
    detail: "No draft · first stroke starts one",
  };
}

function eraserBeforePane(
  before: ReturnType<typeof useResultImage>,
  result: Candidate,
  hd: boolean
): StagePane | undefined {
  if (!before.isSuccess) {
    return undefined;
  }
  const resultLabel = shortId("C", result.resultId);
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
  result: Candidate
): StagePane {
  const pane = eraserBeforePane(before, result, false);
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
}: {
  unprepared: boolean;
  before: ReturnType<typeof useResultImage>;
  current: CleanupPreview | null;
  initial: { isError: boolean; error: unknown };
  result: Candidate;
  strokes: number;
  env: EditorEnv;
  canvas: {
    attach: AttachCanvasInteraction;
    onFrame: (frame: StageFrame) => void;
    interactive: boolean;
  };
}): StagePane {
  if (unprepared) {
    return unpreparedPane(before, result);
  }
  if (current === null) {
    return {
      role: "After",
      caption: ["Draft", dims(result)],
      message: initial.isError
        ? message(initial.error)
        : "Reading eraser input…",
      alert: initial.isError,
    };
  }
  return {
    role: "After",
    caption: [
      strokes > 0 ? "Draft" : shortId("C", result.resultId),
      dims(result),
    ],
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
  unprepared,
  draft,
  options,
  disabled,
  error,
  erased,
  initial,
  resetVerify,
}: {
  unprepared: boolean;
  draft: Store<Draft>;
  options: string[];
  disabled: boolean;
  error: unknown;
  erased: ErasedPixels | undefined;
  initial: { isError: boolean; refetch: () => Promise<unknown> };
  resetVerify: () => void;
}) {
  const { strokes, redo, brush, full } = useSelector(draft);
  const restored = erased?.restored;
  if (unprepared) {
    return (
      <InspectorPanel title="Eraser" badge="needs Grid">
        <InspectorSection rule="none">
          <PrepareGrid message="The eraser works on finished pixels. Apply Grid, then erase." />
        </InspectorSection>
      </InspectorPanel>
    );
  }
  return (
    <InspectorPanel title="Eraser" badge="to full transparency">
      <InspectorSection label="BRUSH · SQUARE" rule="none">
        <Segmented
          label="Brush size"
          value={brush}
          options={options.map(brushOption)}
          disabled={disabled}
          onChange={(size) => {
            draft.setState((previous) => ({ ...previous, brush: size }));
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
              : `${restored.toLocaleString("en-US")} original RGBA ${restored === 1 ? "pixel" : "pixels"} restored. `}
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
        {initial.isError && (
          <ActionButton
            variant="secondary"
            onClick={() => {
              void initial.refetch();
            }}
          >
            Retry input
          </ActionButton>
        )}
      </InspectorSection>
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
      <ActionButton variant="quiet" disabled={disabled} onClick={onDiscard}>
        Discard draft
      </ActionButton>
      <ActionButton disabled={!canSave} onClick={onSave}>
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
  const { store, onBack, identity } = useEditorEnv();
  useReportDraft("eraser", strokes > 0);
  const requested = useLeaveRequest("eraser");
  const dismiss = useEditorEnv().cancelLeave;
  const handleLeave = () => {
    onBack();
  };
  const label =
    identity.kind === "revision" && store.get().steps.length === 0
      ? identity.inputLabel
      : shortId("C", result.resultId);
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
          <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
          <AlertDialogDescription>
            {store.get().nextTool &&
              "Save to use these changes in the next tool, or discard to continue with the original. "}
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

function eraserNeedsGrid(
  initial: { isError: boolean },
  hd: boolean,
  result: Candidate
) {
  return initial.isError && needsGrid(hd, result);
}

export function EraserTool() {
  const env = useEditorEnv();
  const { projectId } = env;
  const { result } = useEditorCurrent();
  const session = useId();
  const readOnly = useSelector(env.store, (state) => state.readOnly);
  const options = brushOptions(result.width, result.height);
  const draft = useCreateStore<Draft>({
    strokes: [],
    redo: [],
    preview: null,
    previewState: "idle",
    dragging: false,
    brush: String(brushUnit(result.width, result.height)),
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
  const before = useResultImage(result);
  const verification = useVerification(draft, projectId, result.resultId);
  const { reset: resetVerify } = verification;
  const { undo, apply } = useEraserMutations(draft);
  const { reset: resetUndo } = undo;
  const { reset: resetApply } = apply;
  const { attach, onFrame } = useStrokeCanvas(draft, result, {
    undo: resetUndo,
    apply: resetApply,
  });
  const current = currentPreview(preview, initial);
  const erased = useErasedPixels(
    initial.isSuccess ? initial.data.png : undefined,
    result,
    strokes,
    redo.at(-1)
  );
  const pending = strokes.length - verifiedCount(preview);
  const failed = previewState === "failed";
  const locked = undo.isPending || apply.saving;
  const busy = locked || dragging || pending > 0;
  const canSave = canSavePreview(current, state, apply.data?.sha256, busy);
  const error = verification.error ?? undo.error ?? apply.error;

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
  const unprepared = eraserNeedsGrid(initial, env.hd, result);
  const status: StageStatus = {
    ...eraserStatus({
      unprepared,
      applying: apply.isPending,
      failed,
      strokes: strokes.length,
      pending,
      redo: redo.length,
      erased: erased?.total,
      online: env.online,
    }),
    undo: {
      label: "Undo stroke",
      disabled: busy || strokes.length === 0,
      onClick: undoStroke,
    },
    redo: {
      label: "Redo stroke",
      disabled: busy || failed || redo.length === 0,
      onClick: redoStroke,
    },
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
        status={status}
        before={eraserBeforePane(before, result, env.hd)}
        after={eraserAfterPane({
          unprepared,
          before,
          current,
          initial,
          result,
          strokes: strokes.length,
          env,
          canvas: {
            attach,
            onFrame,
            interactive: !readOnly && !locked && !failed,
          },
        })}
        dockHint={`${brush} px`}
        draft={draftChip(strokes.length)}
        actions={actions}
        inspector={
          <EraserInspector
            unprepared={unprepared}
            draft={draft}
            options={options}
            disabled={readOnly || locked || dragging}
            error={error}
            erased={erased}
            initial={initial}
            resetVerify={resetVerify}
          />
        }
        trueSize={eraserTrueSize(current, strokes.length, result, env.hd)}
      />
    </>
  );
}
