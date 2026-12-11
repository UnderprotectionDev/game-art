import {
  cleanupBrushSizeSchema,
  cleanupErrors,
  cleanupErrorSchema,
} from "@gameartcraft/contracts";
import type {
  Candidate,
  CleanupInput,
  CleanupStroke,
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
import { useCallback, useId } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import type { AttachCanvasInteraction } from "../../image-viewer/canvas/grid-canvas";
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
  renderApproval?: (candidate: Candidate, png: string) => ReactNode;
}

function message(error: unknown) {
  const code = cleanupErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success
    ? cleanupErrors[code.data].message
    : "Could not complete cleanup. Try again.";
}

function SavedCleanup({
  editing,
  projectId,
  candidate,
  renderApproval,
}: Props) {
  const preview = useQuery(
    editing.previewCleanup.queryOptions({
      input: { projectId, resultId: candidate.resultId, strokes: [] },
      networkMode: "always",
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
              canvasLabel="Saved cleanup preview"
              identity={candidate.resultId}
            />
            {renderApproval?.(candidate, preview.data.png)}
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
  strokes: CleanupStroke[];
  preview: CleanupPreview | null;
  eraser: boolean;
  brushSize: string;
}

function initialBrushSize(width: number, height: number) {
  const longest = Math.max(width, height);
  // Keep single-pixel precision for small sprites, but use a useful
  // starting footprint on a high-resolution Source instead of 1/1254.
  return String(longest <= 64 ? 1 : Math.min(64, Math.round(longest / 32)));
}

function DraftControls({
  current,
  strokeCount,
  eraser,
  brushSize,
  onSizeChange,
  busy,
  saving,
  savedSha256,
  resultId,
  attach,
  toggleEraser,
  onUndo,
  onApply,
}: {
  current: CleanupPreview;
  strokeCount: number;
  eraser: boolean;
  brushSize: string;
  onSizeChange: (value: string) => void;
  busy: boolean;
  saving: boolean;
  savedSha256: string | undefined;
  resultId: string;
  attach: AttachCanvasInteraction;
  toggleEraser: () => void;
  onUndo: () => void;
  onApply: () => void;
}) {
  const size = cleanupBrushSizeSchema.safeParse(Number(brushSize));
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          aria-pressed={eraser}
          disabled={busy || !size.success}
          onClick={() => {
            toggleEraser();
          }}
        >
          {size.success ? `Eraser (${size.data} px)` : "Eraser"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={busy || strokeCount === 0}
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
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-36">
          <NumberField
            label="Eraser size (px)"
            value={brushSize}
            onChange={onSizeChange}
            min={1}
            max={256}
            step={1}
            disabled={busy}
          />
        </div>
        <p className="text-caption text-workbench-muted-text">
          Square brush · actual image pixels, independent of zoom.
        </p>
      </div>
      {!size.success && (
        <p role="alert">Enter a whole-number eraser size from 1 to 256 px.</p>
      )}
      <ImageViewer
        width={current.width}
        height={current.height}
        src={current.png}
        label="Cleanup draft"
        canvasLabel="Cleanup draft canvas"
        identity={resultId}
        attachInteraction={attach}
        interactive={eraser && !busy && size.success}
      />
      {busy && (
        <output>
          {saving ? "Saving cleanup…" : "Updating cleanup preview…"}
        </output>
      )}
      <Button
        type="button"
        disabled={busy || strokeCount === 0 || savedSha256 === current.sha256}
        onClick={() => {
          onApply();
        }}
      >
        Apply cleanup
      </Button>
    </>
  );
}

function CleanupEditor({
  editing,
  projectId,
  candidate,
  renderApproval,
}: Props) {
  const session = useId();
  const queries = useQueryClient();
  const draft = useCreateStore<Draft>({
    strokes: [],
    preview: null,
    eraser: false,
    brushSize: initialBrushSize(candidate.width, candidate.height),
  });
  const { strokes, preview, eraser, brushSize } = useSelector(draft);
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
  const {
    mutate: erase,
    isPending: erasing,
    error: eraseError,
    reset: resetErase,
  } = useMutation(
    editing.previewCleanup.mutationOptions({
      networkMode: "always",
      onSuccess: (result, input) => {
        draft.setState((previous) => ({
          ...previous,
          strokes: input.strokes,
          preview: result,
        }));
      },
    })
  );
  const undo = useMutation(
    editing.undoCleanup.mutationOptions({
      networkMode: "always",
      onSuccess: (result, input) => {
        draft.setState((previous) => ({
          ...previous,
          strokes: input.strokes.slice(0, result.strokeCount),
          preview: result,
        }));
      },
    })
  );
  const apply = useMutation(
    editing.applyCleanup.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({ queryKey: resultsOptions.queryKey });
      },
    })
  );
  const { mutate: undoStroke, reset: resetUndo } = undo;
  const { reset: resetApply } = apply;
  const attach = useCallback(
    (canvas: HTMLCanvasElement, redraw: () => void) =>
      connectCleanupStroke(
        canvas,
        candidate.width,
        candidate.height,
        () => Number(draft.get().brushSize),
        (stroke, finishPreview) => {
          resetUndo();
          resetApply();
          erase(
            {
              projectId,
              resultId: candidate.resultId,
              strokes: [...draft.get().strokes, stroke],
            },
            { onSettled: finishPreview }
          );
        },
        redraw
      ),
    [
      candidate.width,
      candidate.height,
      candidate.resultId,
      projectId,
      draft,
      erase,
      resetUndo,
      resetApply,
    ]
  );
  const current =
    preview ??
    (initial.isFetchedAfterMount && initial.isSuccess ? initial.data : null);
  const busy = erasing || undo.isPending || apply.isPending;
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
          current={current}
          strokeCount={strokes.length}
          eraser={eraser}
          brushSize={brushSize}
          onSizeChange={(value) => {
            draft.setState((previous) => ({ ...previous, brushSize: value }));
          }}
          busy={busy}
          saving={apply.isPending}
          savedSha256={apply.data?.sha256}
          resultId={candidate.resultId}
          attach={attach}
          toggleEraser={() => {
            draft.setState((previous) => ({
              ...previous,
              eraser: !previous.eraser,
            }));
          }}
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
      {error !== null && <p role="alert">{message(error)}</p>}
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
            renderApproval={renderApproval}
          />
        ))}
    </div>
  );
}

export function ManualCleanup(props: Props) {
  // The disclosure owns its open state. Remember only whether the expensive
  // editor has been opened so collapsing it does not discard an open draft.
  const lifecycle = useCreateStore({ visited: false });
  const visited = useSelector(lifecycle, (state) => state.visited);
  return (
    <section
      aria-label={`Manual cleanup — ${props.candidate.resultId}`}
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
          Manual cleanup
        </CollapsibleTrigger>
        <CollapsibleContent keepMounted={visited}>
          {visited && (
            <CleanupEditor {...props} key={props.candidate.resultId} />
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
