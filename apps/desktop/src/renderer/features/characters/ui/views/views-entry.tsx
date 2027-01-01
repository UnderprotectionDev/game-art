import type { Project } from "@gameartcraft/contracts";
import { VIEW_SIZE_MAX, VIEW_SIZE_MIN } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

type RecordEntry = Project["generationRecords"][number];

/** The core has the last word on colors; this only spares a dead end. */
export function canHaveViews({
  activeRevision,
  tileset,
  revisionResult,
}: RecordEntry) {
  return (
    activeRevision === true &&
    tileset !== true &&
    revisionResult !== undefined &&
    revisionResult.width === revisionResult.height &&
    revisionResult.width >= VIEW_SIZE_MIN &&
    revisionResult.width <= VIEW_SIZE_MAX
  );
}

function entryWords(of: RecordEntry["view"], made: number) {
  if (of !== undefined) {
    return `One of the ${of.characterName} views.`;
  }
  return made === 0
    ? "For a character: show it from 4 or 8 sides."
    : `${made} ${made === 1 ? "view" : "views"} approved.`;
}

/** Opens the direction views of the Asset these Revisions belong to. */
export function ViewsEntry({
  records,
  revisionIds,
  onOpen,
}: {
  records: Project["generationRecords"];
  revisionIds: readonly string[];
  onOpen: (assetId: string) => void;
}) {
  const active = records.find(
    (entry) =>
      entry.approvedRevision !== undefined &&
      revisionIds.includes(entry.approvedRevision.revisionId) &&
      canHaveViews(entry)
  );
  const shown = active?.approvedRevision?.assetId;
  if (shown === undefined) {
    return null;
  }
  // A view opens the page it belongs to, not views of its own.
  const of = records.find(
    ({ approvedRevision, view }) =>
      view !== undefined && approvedRevision?.assetId === shown
  )?.view;
  const assetId = of?.characterAssetId ?? shown;
  const made = new Set(
    records.flatMap(({ activeRevision, view }) =>
      activeRevision === true && view?.characterAssetId === assetId
        ? [view.facing]
        : []
    )
  ).size;
  return (
    <section className="library-views-entry" aria-label="Direction views">
      <h3 className="library-inspector-heading">Direction views</h3>
      <div>
        <p>{entryWords(of, made)}</p>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => {
            onOpen(assetId);
          }}
        >
          Open views
        </Button>
      </div>
    </section>
  );
}
