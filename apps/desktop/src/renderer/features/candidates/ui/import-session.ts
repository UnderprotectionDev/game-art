import type { Candidate, Gallery, Project } from "@gameartcraft/contracts";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import type { EditorTool } from "../../editor/store/editor-store";
import type { EditorOrigin } from "../../editor/ui/workspace/editor-env";
import type { LibraryAnimation } from "../../library/ui/library-browser";
import type { LibraryDetailActions } from "../../library/ui/library-detail";
import type { ImportEditorSettings } from "./import-confirmation";

export type AssetsQueryUtils = Pick<
  CoreQueryUtils["assets"],
  "inspectImport" | "discardImport" | "importPng" | "importedSourcePreview"
>;
export type RevisionEntry = Project["generationRecords"][number] &
  Required<
    Pick<
      Project["generationRecords"][number],
      "approvedRevision" | "revisionResult"
    >
  >;
export function isRevisionEntry(
  record: Project["generationRecords"][number]
): record is RevisionEntry {
  return !!record.approvedRevision && !!record.revisionResult;
}

/** The active Revision to offer from a previous Revision of the same Asset. */
export function activeRevisionOf(
  records: Project["generationRecords"],
  entry: RevisionEntry
) {
  return entry.activeRevision === true
    ? undefined
    : records
        .filter(isRevisionEntry)
        .find(
          (record) =>
            record.activeRevision === true &&
            record.approvedRevision.assetId === entry.approvedRevision.assetId
        );
}

/** Stays true while a retry runs, when the query itself reports pending. */
export function previewUnreadable(query: {
  errorUpdateCount: number;
  isSuccess: boolean;
}) {
  // Query tracks only the fields read while rendering, so `isSuccess` is read
  // first: behind `errorUpdateCount` a first load would never re-render.
  return !query.isSuccess && query.errorUpdateCount > 0;
}

/** The chosen Target Size still has to be applied before approval. */
export function awaitsTargetSize(
  candidate: Candidate,
  settings?: ImportEditorSettings
) {
  return (
    settings !== undefined &&
    (settings.targetSize.width !== candidate.width ||
      settings.targetSize.height !== candidate.height)
  );
}

export interface PngImportProps {
  assets: AssetsQueryUtils;
  projectId: string;
  /** Asks for a PNG, or takes the one dropped on the window. */
  choosePng: (dropped?: File) => Promise<string | null>;
  onImported?: () => Promise<void>;
  renderCandidateTools?: (
    candidate: Candidate,
    settings: ImportEditorSettings | undefined,
    origin: EditorOrigin,
    sourceOnly: boolean
  ) => ReactNode;
  renderCandidateApproval?: (candidate: Candidate, png: string) => ReactNode;
  approvedCandidateIds?: ReadonlySet<string>;
  project?: Project;
  catalog: CoreQueryUtils["library"];
  jobs?: Pick<CoreQueryUtils["jobs"], "list">;
  active?: boolean;
  renderRevision?: (
    entry: RevisionEntry,
    onEdit?: () => void,
    onViewActive?: () => void
  ) => ReactNode;
  renderRevisionEditor?: (
    entry: RevisionEntry,
    origin: EditorOrigin,
    initialTool?: EditorTool
  ) => ReactNode;
  showFolder?: () => Promise<boolean>;
  exportInspection?: ReactNode;
  detailActions?: LibraryDetailActions;
  animations?: readonly LibraryAnimation[];
  onGenerate?: () => void;
  onJobs?: () => void;
}

export interface EditorSelection {
  candidate: Candidate;
  settings?: ImportEditorSettings;
  revisionId?: string;
  initialTool?: EditorTool;
  savedCandidate?: Gallery["candidates"][number];
  name: string;
}
export interface SessionImport {
  name: string;
  file: string;
  settings: ImportEditorSettings;
}
