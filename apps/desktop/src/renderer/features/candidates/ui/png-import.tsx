import type { Candidate, ConfirmImportInput } from "@gameartcraft/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import type { ReactNode } from "react";

import { submitAction } from "../../../ipc/action-id";
import { CandidateEditor, RevisionEditor } from "../../editor/ui/import-editor";
import { useDraftBoundary } from "../../editor/ui/workspace/draft-guard";
import { LibraryBrowser } from "../../library/ui/library-browser";
import type { LibraryAnimations } from "../../library/ui/library-browser";
import {
  candidateItems,
  savedSelection,
} from "../../library/ui/library-candidates";
import { openReferenceSetId } from "../../library/ui/library-state";
import type {
  ImportTrigger,
  ReturnFocus,
  ImportWork,
  LibraryStore,
} from "../../library/ui/library-state";
import { useReferenceSets } from "../../references/ui/reference-sets";
import type { ReferenceSetsModel } from "../../references/ui/reference-sets";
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

/** The Reference Set an import was asked for in, if any. */
function useImportSet(
  sets: ReferenceSetsModel,
  library: LibraryStore,
  trigger: ImportTrigger | undefined
) {
  const filter = useSelector(library, (state) => state.filter);
  const id =
    trigger === "reference-set" ? openReferenceSetId(filter) : undefined;
  return {
    sets,
    id,
    name: sets.sets?.find((set) => set.id === id)?.name,
    add: (result: Pick<Candidate, "resultId" | "sha256">) => {
      if (id !== undefined) {
        sets.add(id, [result]);
      }
    },
  };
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
  references,
  onUseReferenceSet,
  library,
  revisionEditorRequest,
  onCloseRequestedRevisionEditor,
  libraryCollections,
  animations,
}: PngImportProps & {
  library: LibraryStore;
  libraryCollections?: ReactNode;
  animations?: LibraryAnimations;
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
    draftOpenedAt?: number;
    editor?: EditorSelection;
    editorOpenedAt?: number;
    settings?: ImportEditorSettings;
    trigger?: ImportTrigger;
    /** What gets focus back when the import screen or editor closes. */
    returnFocus?: ReturnFocus;
  }>({});
  // Navigation to a Library result dismisses the previous editor or import.
  const browseVersion = useSelector(library, (state) => state.browseVersion);
  const editor = useSelector(view, (state) =>
    state.editorOpenedAt === browseVersion ? state.editor : undefined
  );
  const settings = useSelector(view, (state) => state.settings);
  const returnFocus = useSelector(view, (state) => state.returnFocus);
  const revisions = (project?.generationRecords ?? []).filter(isRevisionEntry);
  const importSet = useImportSet(
    useReferenceSets(references, projectId),
    library,
    useSelector(view, (state) => state.trigger)
  );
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
    onSuccess: async (saved) => {
      importSet.add(saved);
      await queries.invalidateQueries({
        queryKey: catalog.list.queryKey({ input }),
      });
      await onImported?.();
    },
  });
  const chooser = useMutation({
    networkMode: "always",
    mutationFn: async ({
      dropped,
    }: {
      /** The Library button that asked; none for a menu item, a dropped file
       * or changing the file. */
      trigger?: ImportTrigger;
      dropped?: File;
    }): Promise<ImportDraft | undefined> => {
      const file = await choosePng(dropped);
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
    onSuccess: (draft, { trigger: asked }) => {
      if (draft) {
        view.setState((state) => ({
          ...state,
          draft,
          draftOpenedAt: library.state.browseVersion,
          editor: undefined,
          trigger:
            // Changing the file keeps what its import was opened for.
            asked ??
            (state.draftOpenedAt === library.state.browseVersion && state.draft
              ? state.trigger
              : undefined),
        }));
        importPng.reset();
      } else {
        view.setState((state) => ({ ...state, returnFocus: asked }));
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
  const copying = importPng.isPending || savedCandidate !== undefined;
  const draft = useSelector(view, (state) =>
    copying || state.draftOpenedAt === browseVersion ? state.draft : undefined
  );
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
  /** The newest work made from the import, or the import when it has none. */
  const existingWork = (): ImportWork | undefined => {
    if (existing === undefined || gallery.isFetching) {
      return undefined;
    }
    const item = candidateItems(gallery.data, {
      setAside: detailActions?.setAside,
    }).imports.find(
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
  const importsIntoSet = importSet.id !== undefined;
  const complete = useCallback(() => {
    if (savedCandidate && importsIntoSet) {
      library.setState((state) => ({
        ...state,
        selectedId: savedCandidate.resultId,
      }));
      view.setState(() => ({ returnFocus: "reference-set" }));
      resetImport();
    } else if (savedCandidate && draft && settings) {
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
  }, [
    draft,
    savedCandidate,
    importsIntoSet,
    resetImport,
    settings,
    library,
    view,
  ]);
  const pending = chooser.isPending || importPng.isPending || discard.isPending;
  const busy = pending || copying;
  const choose = useEffectEvent(() => {
    chooser.mutate({ dropped: library.state.droppedPng });
  });
  const importRequest = useSelector(library, (state) => state.importRequest);
  const answered = useRef(importRequest);
  useEffect(() => {
    // A PNG dropped during another import waits for it; a menu request while
    // the file dialog is open does not open a second one.
    if (
      answered.current === importRequest ||
      (busy && library.state.droppedPng !== undefined)
    ) {
      return;
    }
    answered.current = importRequest;
    if (!busy) {
      choose();
    }
  }, [busy, importRequest, library]);
  if (draft) {
    return (
      <ImportConfirmation
        draft={draft}
        pending={pending}
        setName={importSet.name}
        existingWork={existingWork()}
        error={importPng.error ?? undefined}
        saved={importPng.data}
        settings={settings}
        onChange={() => {
          chooser.mutate({});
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
          if (importsIntoSet && existing) {
            importSet.add(existing.result);
            library.setState((state) => ({
              ...state,
              selectedId: existing.result.resultId,
            }));
            view.setState((state) => ({
              ...state,
              returnFocus: "reference-set",
            }));
            return;
          }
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
    const original = candidateItems(gallery.data, {
      setAside: detailActions?.setAside,
    }).imports.find(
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
      referenceSets={importSet.sets}
      libraryCollections={libraryCollections}
      animations={animations}
      onUseReferenceSet={onUseReferenceSet}
      showFolder={showFolder}
      library={library}
      damagedRecords={project?.damagedRecords}
      pending={pending}
      chooser={{
        ...chooser,
        mutate: (trigger) => {
          chooser.mutate({ trigger });
        },
      }}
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
