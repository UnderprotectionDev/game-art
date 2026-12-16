import type { Project } from "@gameartcraft/contracts";

import { isRevisionEntry } from "../../candidates/ui/import-session";
import type {
  EditorSelection,
  PngImportProps,
} from "../../candidates/ui/import-session";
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
  onBack: () => void;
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
  const { assetId } = entry.approvedRevision;
  const ordinal =
    records
      .filter((record) => record.approvedRevision.assetId === assetId)
      .indexOf(entry) + 1;
  const label = `${shortId("A", assetId)} / R${ordinal}`;
  return (
    <div className="library-editor-surface">
      {renderRevisionEditor?.(
        entry,
        {
          breadcrumb: `Library › ${editor.name} › Revision R${ordinal}`,
          title: `${editor.name} · ${label}`,
          subtitle:
            entry.activeRevision === true
              ? "Active Revision · read-only"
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
  onBack,
}: Pick<PngImportProps, "renderCandidateTools"> & {
  editor: EditorSelection;
  onBack: () => void;
}) {
  const label = shortId("C", editor.candidate.resultId);
  return (
    <div className="library-editor-surface">
      {renderCandidateTools?.(
        editor.candidate,
        editor.settings,
        {
          breadcrumb: `Library › ${editor.name} › Candidate`,
          title: `Edit ${label}`,
          subtitle:
            editor.settings?.artType === "hd"
              ? "HD Candidate"
              : "Imported Candidate",
          inputLabel: label,
          onBack,
        },
        editor.savedCandidate?.sourceOnly === true
      )}
    </div>
  );
}
