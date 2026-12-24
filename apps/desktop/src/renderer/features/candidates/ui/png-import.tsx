import type { ConfirmImportInput } from "@gameartcraft/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useCallback } from "react";

import { submitAction } from "../../../ipc/action-id";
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
    sessionImports: ReadonlyMap<string, SessionImport>;
  }>({ sessionImports: new Map() });
  const draft = useSelector(view, (state) => state.draft);
  // Navigation to a Library result dismisses the previous editor.
  const browseVersion = useSelector(library, (state) => state.browseVersion);
  const editor = useSelector(view, (state) =>
    state.editorOpenedAt === browseVersion ? state.editor : undefined
  );
  const settings = useSelector(view, (state) => state.settings);
  const sessionImports = useSelector(view, (state) => state.sessionImports);
  const setEditor = (next?: EditorSelection) => {
    view.setState((state) => ({
      ...state,
      editor: next,
      editorOpenedAt: library.state.browseVersion,
    }));
  };
  const importPng = useMutation({
    networkMode: "always",
    mutationFn: async ({
      sha256,
      ...request
    }: Omit<ConfirmImportInput, "actionId"> & { sha256: string }) =>
      await submitAction(
        ["assets", "importPng"],
        { projectId: request.projectId, sha256, artType: request.artType },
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
        detail: undefined,
        filter: "candidates",
        shelf: undefined,
        search: "",
      }));
      view.setState((state) => ({
        draft: undefined,
        settings: undefined,
        editor: { candidate, settings, name },
        editorOpenedAt: library.state.browseVersion,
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
              sha256: draft.inspection.sha256,
              ...(next.artType === "hd" && { artType: next.artType }),
            });
          }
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
        onBack={() => {
          setEditor(undefined);
          onCloseRequestedRevisionEditor?.();
        }}
      />
    );
  }
  if (editor) {
    return (
      <CandidateEditor
        editor={editor}
        project={project}
        projectId={projectId}
        catalog={catalog}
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
      sessionImports={sessionImports}
      damagedRecords={project?.damagedRecords}
      pending={pending}
      chooser={chooser}
      reveal={reveal}
      onEdit={setEditor}
    />
  );
}
