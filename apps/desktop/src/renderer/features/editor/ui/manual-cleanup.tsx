import { cleanupErrors, cleanupErrorSchema } from "@gameartcraft/contracts";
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
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useCallback, useId } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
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
}

function DraftControls({
  current,
  strokeCount,
  eraser,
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
  busy: boolean;
  saving: boolean;
  savedSha256: string | undefined;
  resultId: string;
  attach: (canvas: HTMLCanvasElement) => () => void;
  toggleEraser: () => void;
  onUndo: () => void;
  onApply: () => void;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          aria-pressed={eraser}
          disabled={busy}
          onClick={() => {
            toggleEraser();
          }}
        >
          Eraser (1 px)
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
      <ImageViewer
        width={current.width}
        height={current.height}
        src={current.png}
        label="Cleanup draft"
        canvasLabel="Cleanup draft canvas"
        identity={resultId}
        attachInteraction={attach}
        interactive={eraser && !busy}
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
  });
  const { strokes, preview, eraser } = useSelector(draft);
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
    (canvas: HTMLCanvasElement) =>
      connectCleanupStroke(
        canvas,
        candidate.width,
        candidate.height,
        (stroke) => {
          resetUndo();
          resetApply();
          erase({
            projectId,
            resultId: candidate.resultId,
            strokes: [...draft.get().strokes, stroke],
          });
        }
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
        preserved. Drag on the enlarged preview to erase. Unsaved strokes belong
        to this open editor.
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
