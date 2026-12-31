import type { ClipTarget, Project } from "@gameartcraft/contracts";

import type { RevisionEntry } from "../../../candidates/ui/import-session";
import { ClipEditor } from "./clip-editor";
import type { RenderGodot, SheetPage } from "./clip-editor-env";
import { CompareLoops } from "./compare-loops";
import type { ClipsQueryUtils } from "./use-clip-document";

/** One clip to edit or to see as its sprite sheet, or up to three to compare. */
export type ClipRequest =
  | {
      target: ClipTarget;
      sheet?: SheetPage;
      /** Starts with the approval, for a clip that was already reviewed. */
      approve?: boolean;
    }
  | { compare: readonly ClipTarget[] };

/** The clip page the Library tab shows in place of the gallery. */
export type ClipView = ClipRequest & {
  /** The tab Back returns to. */
  from: "library" | "jobs";
  /** Browsing the Library again closes the page. */
  browseVersion: number;
};

export function ClipSurface({
  clips,
  project,
  view,
  hidden,
  onView,
  onShowInLibrary,
  renderGodot,
  onBack,
  onReview,
}: {
  clips: ClipsQueryUtils;
  project: Pick<Project, "id" | "generationRecords">;
  view: ClipView;
  hidden: boolean;
  onShowInLibrary: (entry: RevisionEntry) => void;
  renderGodot: RenderGodot;
  onView: (view: ClipView) => void;
  onBack: () => void;
  onReview?: (jobId: string, resultId: string) => void;
}) {
  const { from, browseVersion } = view;
  const openTarget = (target: ClipTarget) => {
    onView({ from, browseVersion, target });
  };
  const shared = {
    clips,
    projectId: project.id,
    records: project.generationRecords,
    onBack,
  };
  return (
    <div className="library-surface" hidden={hidden}>
      {"target" in view ? (
        <ClipEditor
          {...shared}
          target={view.target}
          from={from === "jobs" ? "Jobs" : "Library"}
          onShowInLibrary={onShowInLibrary}
          renderGodot={renderGodot}
          onOpenTarget={openTarget}
          onReview={onReview}
          sheet={view.sheet}
          approve={view.approve}
          onSheet={(sheet) => {
            onView({ ...view, sheet });
          }}
        />
      ) : (
        <CompareLoops {...shared} targets={view.compare} onEdit={openTarget} />
      )}
    </div>
  );
}
