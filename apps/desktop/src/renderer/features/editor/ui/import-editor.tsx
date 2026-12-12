import type { Project } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import { ArrowLeftIcon } from "lucide-react";
import type { ReactNode } from "react";

import {
  activeRevisionOf,
  awaitsTargetSize,
  isRevisionEntry,
} from "../../candidates/ui/import-session";
import type {
  EditorSelection,
  PngImportProps,
  SessionImport,
} from "../../candidates/ui/import-session";
import { CandidateDetail } from "../../candidates/ui/imported-candidate-detail";
import { revealDetail } from "../../candidates/ui/reveal-detail";
import { SavedCandidateDetail } from "../../library/ui/saved-candidate-detail";

export function RevisionEditor({
  editor,
  project,
  renderRevision,
  onBack,
  onNavigate,
}: {
  editor: EditorSelection;
  project?: Project;
  renderRevision?: PngImportProps["renderRevision"];
  onBack: () => void;
  onNavigate: (editor: EditorSelection) => void;
}) {
  const records = project?.generationRecords ?? [];
  const entry = records
    .filter(isRevisionEntry)
    .find((record) => record.approvedRevision.revisionId === editor.revisionId);
  const active = entry && activeRevisionOf(records, entry);
  return (
    <section className="import-editor" aria-label="Editor">
      <header className="border-workbench-divider flex items-center gap-3 border-b pb-3">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeftIcon /> Library
        </Button>
        <h1
          key={editor.candidate.resultId}
          ref={revealDetail}
          tabIndex={-1}
          className="text-heading-compact font-semibold outline-none"
        >
          {editor.name}
        </h1>
      </header>
      <div className="mx-auto max-w-[1100px] pt-5">
        {entry ? (
          renderRevision?.(
            entry,
            true,
            undefined,
            active
              ? () => {
                  onNavigate({
                    candidate: active.revisionResult,
                    revisionId: active.approvedRevision.revisionId,
                    name: editor.name,
                  });
                }
              : undefined
          )
        ) : (
          <p role="alert">This Revision is unavailable.</p>
        )}
      </div>
    </section>
  );
}

export function CandidateEditor({
  editor,
  assets,
  catalog,
  projectId,
  sessionImports,
  approvedCandidateIds,
  renderCandidateApproval,
  renderCandidateTools,
  onBack,
}: Pick<
  PngImportProps,
  | "assets"
  | "catalog"
  | "projectId"
  | "approvedCandidateIds"
  | "renderCandidateApproval"
  | "renderCandidateTools"
> & {
  editor: EditorSelection;
  sessionImports: ReadonlyMap<string, SessionImport>;
  onBack: () => void;
}) {
  const approved =
    approvedCandidateIds?.has(editor.candidate.resultId) ?? false;
  const renderApproval = (png: string): ReactNode => {
    // A Source without its Palette Lock result cannot be approved.
    if (editor.savedCandidate?.sourceOnly === true) {
      return null;
    }
    return awaitsTargetSize(editor.candidate, editor.settings) ? (
      <p>
        Apply the selected Target Size before approving the prepared Candidate.
      </p>
    ) : (
      renderCandidateApproval?.(editor.candidate, png)
    );
  };
  return (
    <section className="import-editor" aria-label="Editor">
      <header className="border-workbench-divider flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeftIcon /> Library
        </Button>
        <h1
          key={editor.candidate.resultId}
          ref={revealDetail}
          tabIndex={-1}
          className="text-heading-compact font-semibold outline-none"
        >
          {editor.name}
        </h1>
        <Badge variant="working-draft">
          {editor.settings?.artType === "hd" ? "HD" : "Pixel art"} · Candidate
        </Badge>
      </header>
      <div className="import-editor-layout">
        <div className="min-w-0 space-y-3">
          <h2 className="text-subhead font-semibold">Source</h2>
          {editor.savedCandidate ? (
            <SavedCandidateDetail
              catalog={catalog}
              projectId={projectId}
              candidate={editor.savedCandidate}
              approved={approved}
              renderApproval={renderApproval}
            />
          ) : (
            <CandidateDetail
              assets={assets}
              projectId={projectId}
              candidate={editor.candidate}
              approved={approved}
              externalFile={sessionImports.get(editor.candidate.resultId)?.file}
              renderApproval={renderApproval}
            />
          )}
        </div>
        <div className="min-w-0 space-y-3">
          <h2 className="text-subhead font-semibold">Editor</h2>
          {editor.settings && (
            <p className="text-label font-mono">
              Target Size {editor.settings.targetSize.width} ×{" "}
              {editor.settings.targetSize.height} px
            </p>
          )}
          {editor.settings?.artType === "hd" && (
            <p>
              Original dimensions preserved. Pixel grid and Palette Lock are not
              applied in HD mode.
            </p>
          )}
          {renderCandidateTools?.(editor.candidate, editor.settings)}
        </div>
      </div>
    </section>
  );
}
