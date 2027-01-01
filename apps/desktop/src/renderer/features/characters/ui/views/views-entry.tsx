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
  const assetId = active?.approvedRevision?.assetId;
  return assetId === undefined ? null : (
    <section className="library-views-entry" aria-label="Direction views">
      <h3 className="library-inspector-heading">Direction views</h3>
      <div>
        <p>Show this character from 4 or 8 sides.</p>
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
