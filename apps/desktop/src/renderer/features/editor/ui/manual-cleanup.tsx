import {
  cleanupBrushSizeSchema,
  cleanupDraftWithinLimits,
  cleanupErrors,
  cleanupErrorSchema,
} from "@gameartcraft/contracts";
import type {
  Candidate,
  CleanupInput,
  CleanupBrushStroke,
  CleanupPreview,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@gameartcraft/ui/components/collapsible";
import { NumberField } from "@gameartcraft/ui/components/number-field";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/store";
import { useCallback, useEffect, useId } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import type {
  AttachCanvasInteraction,
  ViewSettings,
} from "../../image-viewer/canvas/grid-canvas";
import { ImageViewer } from "../../image-viewer/ui/image-viewer";
import { connectCleanupStroke } from "../canvas/cleanup-stroke";

type Editing = Pick<
  CoreQueryUtils["editing"],
  "previewCleanup" | "undoCleanup" | "applyCleanup" | "listCleanupResults"
>;
interface Props {
  editing: Editing;
  projectId: string;
  candidate: Candidate;
  smooth?: boolean;
  renderApproval?: (candidate: Candidate, png: string) => ReactNode;
}

interface Continuation {
  renderContinuation: (saved: Candidate) => ReactNode;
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
    : "Could not complete cleanup. Try again.";
}

function SavedCleanup({
  editing,
  projectId,
  candidate,
  smooth,
  renderApproval,
  renderContinuation,
}: Props & Continuation) {
  const preview = useQuery(
    editing.previewCleanup.queryOptions({
      input: { projectId, resultId: candidate.resultId, strokes: [] },
      networkMode: "always",
      gcTime: 0,
      retry: false,
    })
  );
  return (
    <figure className="border-workbench-divider rounded-card min-w-0 space-y-2 border p-3">
      <figcaption className="text-caption break-all">
        Saved cleanup Candidate · {candidate.resultId}
      </figcaption>
      {preview.isFetching && <output>Reading saved cleanup…</output>}
      {preview.isError && <p role="alert">{message(preview.error)}</p>}
      {preview.isFetchedAfterMount &&
        preview.isSuccess &&
        (preview.data.sha256 === candidate.sha256 ? (
          <>
            <ImageViewer
              width={candidate.width}
              height={candidate.height}
              src={preview.data.png}
              label="Saved cleanup result"
              smooth={smooth}
              canvasLabel="Saved cleanup preview"
              identity={candidate.resultId}
            />
            {renderApproval?.(candidate, preview.data.png)}
            {renderContinuation(candidate)}
          </>
        ) : (
          <p role="alert">
            Saved cleanup preview does not match the Candidate.
          </p>
        ))}
    </figure>
  );
}

interface Draft {
  // Intent history includes gestures accepted while Rust verifies a prefix.
  strokes: CleanupBrushStroke[];
  preview: CleanupPreview | null;
  previewState: "idle" | "processing" | "failed";
  dragging: boolean;
  eraser: boolean;
  brushSize: string;
  // The last gesture would have exceeded the draft limit and was not added.
  full: boolean;
}

function initialBrushSize(width: number, height: number) {
  const longest = Math.max(width, height);
  // Keep single-pixel precision for small sprites, but use a useful
  // starting footprint on a high-resolution Source instead of 1/1254.
  return String(longest <= 64 ? 1 : Math.min(64, Math.round(longest / 32)));
}

function canApplyCleanup(
  status: ViewSettings["status"],
  frameVersion: number | undefined,
  current: CleanupPreview,
  actionsBusy: boolean,
  strokeCount: number,
  savedSha256: string | undefined
) {
  return (
    !actionsBusy &&
    status === "ready" &&
    frameVersion === current.strokeCount &&
    strokeCount > 0 &&
    savedSha256 !== current.sha256
  );
}

function BrushSizeField({
  draft,
  disabled,
}: {
  draft: Store<Draft>;
  disabled: boolean;
}) {
  const brushSize = useSelector(draft, (state) => state.brushSize);
  return (
    <>
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-36">
          <NumberField
            label="Eraser size (px)"
            value={brushSize}
            onChange={(value) => {
              draft.setState((previous) => ({
                ...previous,
                brushSize: value,
              }));
            }}
            min={1}
            max={256}
            step={1}
            disabled={disabled}
          />
        </div>
        <p className="text-caption text-workbench-muted-text">
          Square brush · actual image pixels, independent of zoom.
        </p>
      </div>
      {!cleanupBrushSizeSchema.safeParse(Number(brushSize)).success && (
        <p role="alert">Enter a whole-number eraser size from 1 to 256 px.</p>
      )}
    </>
  );
}

function StrokeToolbar({
  draft,
  eraserDisabled,
  undoDisabled,
  onUndo,
}: {
  draft: Store<Draft>;
  eraserDisabled: boolean;
  undoDisabled: boolean;
  onUndo: () => void;
}) {
  const strokeCount = useSelector(draft, (state) => state.strokes.length);
  const eraser = useSelector(draft, (state) => state.eraser);
  const size = useSelector(draft, (state) =>
    cleanupBrushSizeSchema.safeParse(Number(state.brushSize))
  );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant={eraser ? "default" : "secondary"}
        aria-pressed={eraser}
        disabled={eraserDisabled}
        onClick={() => {
          draft.setState((previous) => ({
            ...previous,
            eraser: !previous.eraser,
          }));
        }}
      >
        {size.success ? `Eraser (${size.data} px)` : "Eraser"}
      </Button>
      <Button
        type="button"
        variant="secondary"
        disabled={undoDisabled}
        onClick={() => {
          onUndo();
        }}
      >
        Undo stroke
      </Button>
      <output>
        {strokeCount} {strokeCount === 1 ? "stroke" : "strokes"}
      </output>
      {strokeCount === 0 && (
        <p className="text-caption text-workbench-muted-text">
          No stroke to undo.
        </p>
      )}
    </div>
  );
}

function DraftControls({
  draft,
  current,
  locked,
  saving,
  view,
  savedSha256,
  resultId,
  attach,
  smooth,
  onUndo,
  onApply,
}: {
  draft: Store<Draft>;
  current: CleanupPreview;
  locked: boolean;
  saving: boolean;
  view: Store<ViewSettings>;
  savedSha256: string | undefined;
  resultId: string;
  attach: AttachCanvasInteraction;
  smooth?: boolean;
  onUndo: () => void;
  onApply: () => void;
}) {
  const { strokes, preview, eraser, brushSize, previewState, dragging, full } =
    useSelector(draft);
  const strokeCount = strokes.length;
  const pendingCount = strokeCount - (preview?.strokeCount ?? 0);
  const failed = previewState === "failed";
  const verifying = pendingCount > 0 && !failed;
  const size = cleanupBrushSizeSchema.safeParse(Number(brushSize));
  const status = useSelector(view, (state) => state.status);
  const frameVersion = useSelector(view, (state) => state.frameVersion);
  const actionsBusy = locked || dragging || pendingCount > 0;
  return (
    <>
      <StrokeToolbar
        draft={draft}
        eraserDisabled={locked || dragging || failed || !size.success}
        undoDisabled={actionsBusy || strokeCount === 0}
        onUndo={onUndo}
      />
      <BrushSizeField draft={draft} disabled={locked || dragging || failed} />
      {full && (
        <p role="alert">
          {cleanupErrors.PROCESSING_LIMIT.message} The last stroke was not
          added. Use shorter drags, or apply cleanup and continue from the saved
          Candidate.
        </p>
      )}
      <ImageViewer
        width={current.width}
        height={current.height}
        src={current.png}
        label="Cleanup draft"
        canvasLabel="Cleanup draft canvas"
        smooth={smooth}
        identity={resultId}
        attachInteraction={attach}
        interactive={eraser && !locked && !failed && size.success}
        frameVersion={current.strokeCount}
        viewStore={view}
      />
      {(locked || verifying) && (
        <output>
          {saving ? "Saving cleanup…" : "Updating cleanup preview…"}
        </output>
      )}
      <Button
        type="button"
        disabled={
          !canApplyCleanup(
            status,
            frameVersion,
            current,
            actionsBusy,
            strokeCount,
            savedSha256
          )
        }
        onClick={() => {
          onApply();
        }}
      >
        Apply cleanup
      </Button>
    </>
  );
}

function useCleanupVerification(
  editing: Editing,
  draft: Store<Draft>,
  projectId: string,
  resultId: string,
  pending: boolean,
  previewState: Draft["previewState"]
) {
  const mutation = useMutation(
    editing.previewCleanup.mutationOptions({
      networkMode: "always",
      // The Store owns the last verified frame; don't retain obsolete PNGs
      // and cumulative gesture histories in the mutation cache.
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
  const { mutate: erase } = mutation;
  // Serialize verification and coalesce all gestures entered in flight into
  // the next immutable prefix. The lock is synchronous at the Store boundary,
  // so rerenders/effects cannot dispatch the same pending prefix twice.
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
    erase({ projectId, resultId, strokes: state.strokes });
  }, [draft, pending, previewState, erase, projectId, resultId]);

  return mutation;
}

function CleanupFailure({
  error,
  failed,
  pendingCount,
  dragging,
  draft,
  resetErase,
}: {
  error: unknown;
  failed: boolean;
  pendingCount: number;
  dragging: boolean;
  draft: Store<Draft>;
  resetErase: () => void;
}) {
  return (
    <>
      {(error !== null || failed) && <p role="alert">{message(error)}</p>}
      {failed && (
        <div className="space-y-2">
          <p>
            {pendingCount} unverified{" "}
            {pendingCount === 1 ? "stroke" : "strokes"} retained. The last
            verified result is shown.
          </p>
          <div className="flex flex-wrap gap-2">
            {/* The same strokes can never fit the processing budget. */}
            {errorCode(error).data !== "PROCESSING_LIMIT" && (
              <Button
                variant="secondary"
                disabled={dragging}
                onClick={() => {
                  resetErase();
                  draft.setState((previous) => ({
                    ...previous,
                    previewState: "idle",
                  }));
                }}
              >
                Retry cleanup preview
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={dragging}
              onClick={() => {
                resetErase();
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
          </div>
        </div>
      )}
    </>
  );
}

function CleanupEditor({
  editing,
  projectId,
  candidate,
  smooth,
  renderApproval,
  renderContinuation,
}: Props & Continuation) {
  const session = useId();
  const queries = useQueryClient();
  const draft = useCreateStore<Draft>({
    strokes: [],
    preview: null,
    previewState: "idle",
    dragging: false,
    eraser: false,
    brushSize: initialBrushSize(candidate.width, candidate.height),
    full: false,
  });
  const { strokes, preview, previewState, dragging } = useSelector(draft);
  const view = useCreateStore<ViewSettings>({ zoom: "fit", status: "loading" });
  const identity = { projectId, resultId: candidate.resultId };
  const initialOptions = editing.previewCleanup.queryOptions({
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
  const resultsOptions = editing.listCleanupResults.queryOptions({
    input: identity,
    networkMode: "always",
    retry: false,
  });
  const results = useQuery(resultsOptions);
  const pendingCount = strokes.length - (preview?.strokeCount ?? 0);
  const { error: eraseError, reset: resetErase } = useCleanupVerification(
    editing,
    draft,
    projectId,
    candidate.resultId,
    pendingCount > 0,
    previewState
  );
  const undo = useMutation(
    editing.undoCleanup.mutationOptions({
      networkMode: "always",
      gcTime: 0,
      onSuccess: (result) => {
        draft.setState((previous) => ({
          ...previous,
          strokes: previous.strokes.slice(0, result.strokeCount),
          preview: result,
          full: false,
        }));
      },
    })
  );
  const apply = useMutation(
    editing.applyCleanup.mutationOptions({
      networkMode: "always",
      gcTime: 0,
      onSuccess: async () => {
        await queries.invalidateQueries({ queryKey: resultsOptions.queryKey });
      },
    })
  );
  const { mutate: undoStroke, reset: resetUndo } = undo;
  const { reset: resetApply } = apply;
  const attach = useCallback(
    (canvas: HTMLCanvasElement, redraw: () => void) => {
      const interaction = connectCleanupStroke(
        canvas,
        candidate.width,
        candidate.height,
        () => Number(draft.get().brushSize),
        (stroke) => {
          resetUndo();
          resetApply();
          draft.setState((previous) => {
            const next = [...previous.strokes, stroke];
            return cleanupDraftWithinLimits(next)
              ? { ...previous, strokes: next, full: false }
              : { ...previous, full: true };
          });
        },
        (frameVersion) => {
          const state = draft.get();
          // Pending marks remain visible over the precise prefix currently
          // decoded in the canvas, not the prefix merely returned from Rust.
          const end =
            state.previewState === "failed"
              ? (state.preview?.strokeCount ?? 0)
              : state.strokes.length;
          return state.strokes.slice(frameVersion, end);
        },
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
    [candidate.width, candidate.height, draft, resetUndo, resetApply]
  );
  const current =
    preview ??
    (initial.isFetchedAfterMount && initial.isSuccess ? initial.data : null);
  const locked = undo.isPending || apply.isPending;
  const failed = previewState === "failed";
  const input: CleanupInput = { ...identity, strokes };
  const error = eraseError ?? undo.error ?? apply.error;
  return (
    <div className="space-y-3">
      <p className="text-caption text-workbench-muted-text">
        Local · Input {candidate.resultId}. Source {candidate.sourceId} is
        preserved. Select the eraser, set its size, then click or drag on the
        preview. Unsaved strokes belong to this open editor.
      </p>
      {initial.isFetching && <output>Reading cleanup input…</output>}
      {initial.isError && (
        <>
          <p role="alert">{message(initial.error)}</p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              void initial.refetch();
            }}
          >
            Retry input
          </Button>
        </>
      )}
      {current && (
        <DraftControls
          draft={draft}
          current={current}
          locked={locked}
          saving={apply.isPending}
          view={view}
          savedSha256={apply.data?.sha256}
          resultId={candidate.resultId}
          attach={attach}
          smooth={smooth}
          onUndo={() => {
            resetErase();
            resetApply();
            undoStroke(input);
          }}
          onApply={() => {
            resetErase();
            resetUndo();
            apply.mutate({ input, expectedSha256: current.sha256 });
          }}
        />
      )}
      <CleanupFailure
        error={error}
        failed={failed}
        pendingCount={pendingCount}
        dragging={dragging}
        draft={draft}
        resetErase={resetErase}
      />
      {apply.isSuccess && <output>Cleanup candidate saved.</output>}
      {results.isError && <p role="alert">{message(results.error)}</p>}
      {results.isFetchedAfterMount &&
        results.isSuccess &&
        results.data.map((saved) => (
          <SavedCleanup
            key={saved.resultId}
            editing={editing}
            projectId={projectId}
            candidate={saved}
            smooth={smooth}
            renderApproval={renderApproval}
            renderContinuation={renderContinuation}
          />
        ))}
    </div>
  );
}

export function ManualCleanup({
  title = "Manual cleanup",
  ...props
}: Props & { title?: string }) {
  // The disclosure owns its open state. Remember only whether the expensive
  // editor has been opened so collapsing it does not discard an open draft.
  const lifecycle = useCreateStore({ visited: false });
  const visited = useSelector(lifecycle, (state) => state.visited);
  return (
    <section
      aria-label={`${title} — ${props.candidate.resultId}`}
      className="border-workbench-divider space-y-3 border-t pt-3"
    >
      <Collapsible
        className="space-y-3"
        onOpenChange={(open) => {
          if (open) {
            lifecycle.setState(() => ({ visited: true }));
          }
        }}
      >
        <CollapsibleTrigger render={<Button variant="secondary" />}>
          {title}
        </CollapsibleTrigger>
        <CollapsibleContent keepMounted={visited}>
          {visited && (
            <CleanupEditor
              {...props}
              key={props.candidate.resultId}
              renderContinuation={(saved) => (
                <ManualCleanup
                  {...props}
                  candidate={saved}
                  title="Continue cleanup"
                />
              )}
            />
          )}
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}

export function ApprovalWithCleanup({
  png,
  renderApproval,
  ...props
}: Props & {
  png: string;
  renderApproval: NonNullable<Props["renderApproval"]>;
}) {
  return (
    <>
      {renderApproval(props.candidate, png)}
      <ManualCleanup {...props} renderApproval={renderApproval} />
    </>
  );
}
