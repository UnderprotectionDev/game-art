import type { ClipTarget, Project } from "@gameartcraft/contracts";

import { ClipEditor } from "./clip-editor";
import { CompareLoops } from "./compare-loops";
import type { ClipsQueryUtils } from "./use-clip-document";

/** One clip to edit, or up to three to compare. */
export type ClipRequest =
  | { target: ClipTarget }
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
  onBack,
}: {
  clips: ClipsQueryUtils;
  project: Pick<Project, "id" | "generationRecords">;
  view: ClipView;
  hidden: boolean;
  onView: (view: ClipView) => void;
  onBack: () => void;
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
          onOpenTarget={openTarget}
        />
      ) : (
        <CompareLoops {...shared} targets={view.compare} onEdit={openTarget} />
      )}
    </div>
  );
}
