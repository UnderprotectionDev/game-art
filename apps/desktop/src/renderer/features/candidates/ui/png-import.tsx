import type { Candidate, ConfirmImportInput } from "@gameartcraft/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useCallback } from "react";

import { submitAction } from "../../../ipc/action-id";
import { CandidateEditor, RevisionEditor } from "../../editor/ui/import-editor";
import { useDraftBoundary } from "../../editor/ui/workspace/draft-guard";
import { LibraryBrowser } from "../../library/ui/library-browser";
import {
  candidateItems,
  savedSelection,
} from "../../library/ui/library-candidates";
import type {
  ImportTrigger,
  ReturnFocus,
  ImportWork,
  LibraryStore,
} from "../../library/ui/library-state";
import { fileStem } from "./candidate-size";
import {
  fileName,
  ImportConfirmation,
  isSourceSize,
} from "./import-confirmation";
import type { ImportDraft, ImportEditorSettings } from "./import-confirmation";
import { isRevisionEntry } from "./import-session";
import type { EditorSelection, PngImportProps } from "./import-session";

export function revisionIds(
  entries: readonly { approvedRevision: { revisionId: string } }[]
): ReadonlySet<string> {
  return new Set(entries.map((entry) => entry.approvedRevision.revisionId));
}

export function PngImport({
  assets,
  projectId,
  choosePng,
  onImported,
  renderCandidateTools,
  renderCandidateApproval,
  approvedCandidateIds,
  project,
  catalog,
  jobs,
  active = true,
  renderRevision,
  renderRevisionEditor,
  showFolder,
  exportInspection,
  detailActions,
  onGenerate,
  onJobs,
  library,
  revisionEditorRequest,
  onCloseRequestedRevisionEditor,
}: PngImportProps & {
  library: LibraryStore;
  revisionEditorRequest?: { editor: EditorSelection; browseVersion: number };
  onCloseRequestedRevisionEditor?: () => void;
}) {
  const queries = useQueryClient();
  const boundary = useDraftBoundary();
  const reveal = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      if ((await showFolder?.()) !== true) {
        throw new Error("Folder unavailable");
      }
    },
  });
  const input = { projectId };
  // View-local selections cannot be inferred from records: the user can choose
  // a different result or filter without changing any saved project data.
  const view = useCreateStore<{
    draft?: ImportDraft;
    editor?: EditorSelection;
    editorOpenedAt?: number;
    settings?: ImportEditorSettings;
    trigger?: ImportTrigger;
    /** What gets focus back when the import screen or editor closes. */
    returnFocus?: ReturnFocus;
  }>({});
  const draft = useSelector(view, (state) => state.draft);
  // Navigation to a Library result dismisses the previous editor.
  const browseVersion = useSelector(library, (state) => state.browseVersion);
  const editor = useSelector(view, (state) =>
    state.editorOpenedAt === browseVersion ? state.editor : undefined
  );
  const settings = useSelector(view, (state) => state.settings);
  const returnFocus = useSelector(view, (state) => state.returnFocus);
  const existing = draft?.inspection?.existing;
  // Shares the Library's own list, which the import screen replaces.
  const gallery = useQuery(
    catalog.list.queryOptions({
      input,
      enabled: existing !== undefined,
      networkMode: "always",
      retry: false,
    })
  );
  const revisions = (project?.generationRecords ?? []).filter(isRevisionEntry);
  const setEditor = (next?: EditorSelection) => {
    view.setState((state) => ({
      ...state,
      editor: next && {
        ...next,
        knownRevisionIds: revisionIds(revisions),
      },
      editorOpenedAt: library.state.browseVersion,
    }));
  };
  const show = (filter: string, resultId: string) => {
    library.setState((state) => ({
      ...state,
      selectedId: resultId,
      detail: undefined,
      filter,
      shelf: undefined,
      search: "",
      tag: undefined,
    }));
  };
  /** Opens an unapproved result in the editor, or an Asset's detail. */
  const openWork = (work: ImportWork) => {
    if (work.kind === "result") {
      show("candidates", work.saved.result.resultId);
      setEditor(savedSelection(work.saved, work.name));
      return;
    }
    const { resultId } = work.entry.revisionResult;
    show(work.entry.activeRevision === true ? "all" : "previous", resultId);
    library.setState((state) => ({ ...state, detail: { resultId } }));
  };
  /** The newest work made from the import, or the import when it has none. */
  const existingWork = (): ImportWork | undefined => {
    if (existing === undefined || gallery.isFetching) {
      return undefined;
    }
    const item = candidateItems(gallery.data).imports.find(
      ({ candidate }) => candidate.resultId === existing.result.resultId
    );
    return (
      item?.work ?? {
        kind: "result",
        saved: item?.saved ?? {
          result: existing.result,
          origin: "import",
          targetSize: null,
          artType: null,
          fileName: existing.fileName,
        },
        name: item?.name ?? fileStem(existing.fileName ?? "Imported PNG"),
      }
    );
  };
  /** Shows what the editor session made: a new approval, or its last result. */
  const leaveEditor = (opened: EditorSelection, latest?: Candidate) => {
    const approved = revisions.filter(
      (entry) =>
        entry.activeRevision === true &&
        entry.sourceId === opened.candidate.sourceId &&
        opened.knownRevisionIds?.has(entry.approvedRevision.revisionId) ===
          false
    );
    const asset =
      approved.find(
        (entry) => entry.approvedCandidateResultId === latest?.resultId
      ) ?? approved.at(0);
    if (asset) {
      show("all", asset.revisionResult.resultId);
    } else if (
      opened.revisionId === undefined ||
      (latest && latest.resultId !== opened.candidate.resultId)
    ) {
      show("candidates", (latest ?? opened.candidate).resultId);
    }
    library.setState((state) => ({
      ...state,
      shownId: (latest ?? opened.candidate).resultId,
    }));
    setEditor(undefined);
    view.setState((state) => ({ ...state, returnFocus: "selection" }));
  };
  const importPng = useMutation({
    networkMode: "always",
    mutationFn: async ({
      sha256,
      ...request
    }: Omit<ConfirmImportInput, "actionId"> & { sha256: string }) =>
      await submitAction(
        ["assets", "importPng"],
        {
          projectId: request.projectId,
          sha256,
          artType: request.artType,
          targetSize: request.targetSize,
        },
        async (actionId) =>
          await assets.importPng.call({ ...request, actionId })
      ),
    onSuccess: async () => {
      await queries.invalidateQueries({
        queryKey: catalog.list.queryKey({ input }),
      });
      await onImported?.();
    },
  });
  const chooser = useMutation({
    networkMode: "always",
    /** The Library button that asked; none when changing the file. */
    mutationFn: async (
      _trigger: ImportTrigger | undefined
    ): Promise<ImportDraft | undefined> => {
      const file = await choosePng();
      if (file === null) {
        return undefined;
      }
      try {
        const inspection = await assets.inspectImport.call(input);
        if (inspection.file !== file) {
          return { file, error: new Error("Selection changed") };
        }
        return { file, inspection };
      } catch (error) {
        return { file, error };
      }
    },
    onSuccess: (next, trigger) => {
      if (next) {
        view.setState((state) => ({
          ...state,
          draft: next,
          editor: undefined,
          trigger: trigger ?? state.trigger,
        }));
        importPng.reset();
      } else {
        view.setState((state) => ({ ...state, returnFocus: trigger }));
      }
    },
  });
  const discard = useMutation({
    networkMode: "always",
    mutationFn: async () => await assets.discardImport.call(input),
    onSettled: () => {
      view.setState((state) => ({
        ...state,
        draft: undefined,
        settings: undefined,
      }));
      importPng.reset();
    },
  });
  const { data: savedCandidate, reset: resetImport } = importPng;
  const complete = useCallback(() => {
    if (savedCandidate && draft && settings) {
      const name = fileStem(fileName(draft.file));
      const candidate = savedCandidate;
      library.setState((state) => ({
        ...state,
        selectedId: candidate.resultId,
        detail: undefined,
        filter: "candidates",
        shelf: undefined,
        search: "",
      }));
      view.setState(() => ({
        draft: undefined,
        settings: undefined,
        editor: { candidate, settings, name, knownRevisionIds: new Set() },
        editorOpenedAt: library.state.browseVersion,
      }));
      resetImport();
    }
  }, [draft, savedCandidate, resetImport, settings, library, view]);
  const pending = chooser.isPending || importPng.isPending || discard.isPending;
  if (draft) {
    return (
      <ImportConfirmation
        draft={draft}
        pending={pending}
        existingWork={existingWork()}
        error={importPng.error ?? undefined}
        saved={importPng.data}
        settings={settings}
        onChange={() => {
          chooser.mutate(undefined);
        }}
        onCancel={() => {
          view.setState((state) => ({
            ...state,
            returnFocus: state.trigger,
          }));
          discard.mutate();
        }}
        onConfirm={(next) => {
          if (draft.inspection) {
            view.setState((state) => ({ ...state, settings: next }));
            importPng.mutate({
              projectId,
              selectionId: draft.inspection.selectionId,
              sha256: draft.inspection.sha256,
              artType: next.artType,
              ...(!isSourceSize(next, draft.inspection) && {
                targetSize: next.targetSize,
              }),
            });
          }
        }}
        onOpenExisting={(work) => {
          discard.mutate();
          openWork(work);
        }}
        onImportAgain={() => {
          view.setState((state) => ({
            ...state,
            draft: { ...draft, importAgain: true },
          }));
        }}
        onContinue={complete}
      />
    );
  }
  const revisionEditor =
    revisionEditorRequest?.browseVersion === browseVersion
      ? revisionEditorRequest.editor
      : editor;
  if (revisionEditor?.revisionId !== undefined) {
    return (
      <RevisionEditor
        key={browseVersion}
        editor={revisionEditor}
        project={project}
        renderRevisionEditor={renderRevisionEditor}
        onBack={(latest?: Candidate) => {
          leaveEditor(revisionEditor, latest);
          onCloseRequestedRevisionEditor?.();
        }}
      />
    );
  }
  if (editor) {
    const original = candidateItems(gallery.data).imports.find(
      ({ candidate }) =>
        candidate.sourceId === editor.candidate.sourceId &&
        candidate.resultId !== editor.candidate.resultId
    );
    return (
      <CandidateEditor
        key={editor.candidate.resultId}
        editor={editor}
        project={project}
        projectId={projectId}
        catalog={catalog}
        renderCandidateTools={renderCandidateTools}
        onBack={(latest?: Candidate) => {
          leaveEditor(editor, latest);
        }}
        onEditOriginal={
          original &&
          (() => {
            boundary.request(() => {
              setEditor(savedSelection(original.saved, original.name));
            }, "library");
          })
        }
      />
    );
  }
  return (
    <LibraryBrowser
      assets={assets}
      catalog={catalog}
      jobs={jobs}
      active={active}
      projectId={projectId}
      approvedCandidateIds={approvedCandidateIds}
      renderRevision={renderRevision}
      renderCandidateApproval={renderCandidateApproval}
      exportInspection={exportInspection}
      detailActions={detailActions}
      onGenerate={onGenerate}
      onJobs={onJobs}
      showFolder={showFolder}
      library={library}
      damagedRecords={project?.damagedRecords}
      pending={pending}
      chooser={chooser}
      reveal={reveal}
      onEdit={setEditor}
      onOpenWork={openWork}
      returnFocus={returnFocus}
      onReturnFocused={() => {
        view.setState((state) => ({ ...state, returnFocus: undefined }));
      }}
    />
  );
}
