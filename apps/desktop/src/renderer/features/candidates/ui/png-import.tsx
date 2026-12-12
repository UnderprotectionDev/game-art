import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useCallback } from "react";

import { CandidateEditor, RevisionEditor } from "../../editor/ui/import-editor";
import { LibraryBrowser } from "../../library/ui/library-browser";
import type { LibraryStore } from "../../library/ui/library-state";
import { fileName, ImportConfirmation } from "./import-confirmation";
import type { ImportDraft, ImportEditorSettings } from "./import-confirmation";
import type {
  EditorSelection,
  PngImportProps,
  SessionImport,
} from "./import-session";

export function PngImport({
  assets,
  projectId,
  choosePng,
  onImported,
  renderCandidateTools,
  renderCandidateApproval,
  approvedCandidateIds,
  project,
  jobs,
  renderRevision,
  showFolder,
  exportInspection,
  library,
}: PngImportProps & { library: LibraryStore }) {
  const queries = useQueryClient();
  const reveal = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      if ((await showFolder?.()) !== true) {
        throw new Error("Folder unavailable");
      }
    },
  });
  const input = { projectId };
  const list = assets.listImports.queryOptions({
    input,
    retry: false,
    networkMode: "always",
  });
  const imports = useQuery(list);
  // View-local selections cannot be inferred from records: the user can choose
  // a different result or filter without changing any saved project data.
  const view = useCreateStore<{
    draft?: ImportDraft;
    editor?: EditorSelection;
    editorOpenedAt?: number;
    settings?: ImportEditorSettings;
    sessionImports: ReadonlyMap<string, SessionImport>;
  }>({ sessionImports: new Map() });
  const draft = useSelector(view, (state) => state.draft);
  // A search submitted after the editor opened shows the results instead.
  const searches = useSelector(library, (state) => state.searchSubmissions);
  const editor = useSelector(view, (state) =>
    state.editorOpenedAt === searches ? state.editor : undefined
  );
  const settings = useSelector(view, (state) => state.settings);
  const sessionImports = useSelector(view, (state) => state.sessionImports);
  const setEditor = (next?: EditorSelection) => {
    view.setState((state) => ({
      ...state,
      editor: next,
      editorOpenedAt: library.state.searchSubmissions,
    }));
  };
  const importPng = useMutation(
    assets.importPng.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({ queryKey: list.queryKey });
        await onImported?.();
      },
    })
  );
  const chooser = useMutation({
    networkMode: "always",
    mutationFn: async (): Promise<ImportDraft | undefined> => {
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
    onSuccess: (next) => {
      if (next) {
        view.setState((state) => ({
          ...state,
          draft: next,
          editor: undefined,
        }));
        importPng.reset();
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
      const name = fileName(draft.file);
      const candidate = savedCandidate;
      library.setState((state) => ({
        ...state,
        selectedId: candidate.resultId,
        filter: "candidates",
        search: "",
      }));
      view.setState((state) => ({
        draft: undefined,
        settings: undefined,
        editor: { candidate, settings, name },
        editorOpenedAt: library.state.searchSubmissions,
        sessionImports: new Map(state.sessionImports).set(candidate.resultId, {
          name,
          file: draft.file,
          settings,
        }),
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
        error={importPng.error ?? undefined}
        saved={importPng.data}
        settings={settings}
        onChange={() => {
          chooser.mutate();
        }}
        onCancel={() => {
          discard.mutate();
        }}
        onConfirm={(next) => {
          if (draft.inspection) {
            view.setState((state) => ({ ...state, settings: next }));
            importPng.mutate({
              projectId,
              selectionId: draft.inspection.selectionId,
            });
          }
        }}
        onContinue={complete}
      />
    );
  }
  if (editor?.revisionId !== undefined) {
    return (
      <RevisionEditor
        editor={editor}
        project={project}
        renderRevision={renderRevision}
        onNavigate={setEditor}
        onBack={() => {
          setEditor(undefined);
        }}
      />
    );
  }
  if (editor) {
    return (
      <CandidateEditor
        editor={editor}
        assets={assets}
        projectId={projectId}
        sessionImports={sessionImports}
        approvedCandidateIds={approvedCandidateIds}
        renderCandidateApproval={renderCandidateApproval}
        renderCandidateTools={renderCandidateTools}
        onBack={() => {
          setEditor(undefined);
        }}
      />
    );
  }
  return (
    <LibraryBrowser
      assets={assets}
      jobs={jobs}
      project={project}
      projectId={projectId}
      approvedCandidateIds={approvedCandidateIds}
      renderRevision={renderRevision}
      renderCandidateApproval={renderCandidateApproval}
      exportInspection={exportInspection}
      showFolder={showFolder}
      imports={imports}
      library={library}
      sessionImports={sessionImports}
      pending={pending}
      chooser={chooser}
      reveal={reveal}
      onEdit={setEditor}
    />
  );
}
