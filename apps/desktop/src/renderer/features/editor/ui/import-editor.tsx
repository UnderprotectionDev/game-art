import type { Candidate, Project } from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";

import { isRevisionEntry } from "../../candidates/ui/import-session";
import type {
  EditorSelection,
  PngImportProps,
} from "../../candidates/ui/import-session";
import { assetRevisions, revisionLabel } from "../../exports/ui/export-data";
import { referenceDisplayName } from "../../styles/ui/profile-reference";
import { shortId } from "./workspace/editor-env";

/** The Library's full-surface editor for an approved Revision. */
export function RevisionEditor({
  editor,
  project,
  renderRevisionEditor,
  onBack,
}: {
  editor: EditorSelection;
  project?: Project;
  renderRevisionEditor?: PngImportProps["renderRevisionEditor"];
  onBack: (latest?: Candidate) => void;
}) {
  const records = (project?.generationRecords ?? []).filter(isRevisionEntry);
  const entry = records.find(
    (record) => record.approvedRevision.revisionId === editor.revisionId
  );
  if (entry === undefined) {
    return (
      <section className="import-editor" aria-label="Editor">
        <p role="alert">This Revision is unavailable.</p>
      </section>
    );
  }
  const { assetId, revisionId } = entry.approvedRevision;
  const revision = revisionLabel(assetRevisions(records, assetId), revisionId);
  const label = `${shortId("A", assetId)} / ${revision}`;
  return (
    <div className="library-editor-surface">
      {renderRevisionEditor?.(
        entry,
        {
          breadcrumb: `Library › ${editor.name} › Revision ${revision}`,
          title: `${editor.name} · ${label}`,
          subtitle:
            entry.activeRevision === true
              ? "Active Revision"
              : "Previous Revision · read-only",
          inputLabel: label,
          onBack,
        },
        editor.initialTool
      )}
    </div>
  );
}

/** The Library's full-surface editor for an imported or saved Candidate. */
export function CandidateEditor({
  editor,
  renderCandidateTools,
  project,
  projectId,
  catalog,
  onBack,
  onEditOriginal,
}: Pick<
  PngImportProps,
  "renderCandidateTools" | "project" | "projectId" | "catalog"
> & {
  editor: EditorSelection;
  onBack: (latest?: Candidate) => void;
  onEditOriginal?: () => void;
}) {
  const { candidate, savedCandidate } = editor;
  const label = shortId("C", candidate.resultId);
  const record = useQuery(
    catalog.record.queryOptions({
      input: { projectId, resultId: candidate.resultId },
      enabled: savedCandidate !== undefined,
      networkMode: "always",
      retry: false,
    })
  );
  const parentId = record.data?.editSource?.revisionId;
  const parent =
    parentId === undefined
      ? undefined
      : project?.generationRecords.find(
          (entry) => entry.approvedRevision?.revisionId === parentId
        );
  const origin = {
    ai: "AI Candidate",
    local: "Local Candidate",
    import: "Imported Candidate",
  }[savedCandidate?.origin ?? "import"];
  return (
    <div className="library-editor-surface">
      {renderCandidateTools?.(
        editor.candidate,
        editor.settings,
        {
          breadcrumb: `Library › ${editor.name} › Candidate`,
          title: `Edit ${editor.name}`,
          subtitle:
            parent === undefined
              ? origin
              : `${origin} · Edit of ${referenceDisplayName(parent)}`,
          inputLabel: label,
          onBack,
          onEditOriginal,
        },
        editor.savedCandidate?.sourceOnly === true
      )}
    </div>
  );
}
