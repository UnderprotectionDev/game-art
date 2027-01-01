import type { SpriteSheet } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import { useClipEditor } from "../clip-editor/clip-editor-env";
import { CopyDetails } from "../clip-editor/copy-details";

const reasons = {
  DISK_FULL: "The disk is full. Free up some space, then try again.",
  WRITE_FAILED:
    "Check that the sprite sheet folder is writable and the PNG isn’t locked, then try again.",
} as const satisfies Record<NonNullable<SpriteSheet["failure"]>, string>;

/** The sheet is packed, but its file isn't in the project folder. */
export function SheetFailed({
  sheet,
  failure,
  projectId,
  revision,
  retrying,
  onRetry,
}: {
  sheet: SpriteSheet;
  failure: NonNullable<SpriteSheet["failure"]>;
  projectId: string;
  revision: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  const { changes } = useClipEditor().document;
  return (
    <div className="sheet-failed">
      <div role="alert">
        <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3L2 20h20L12 3zM12 10v4M12 17v.5" />
        </svg>
        <div>
          <h2>The PNG couldn’t be written</h2>
          <p>
            {reasons[failure]}{" "}
            {changes.length > 0
              ? `${revision} and your working edit are unchanged.`
              : `${revision} is unchanged.`}
          </p>
        </div>
        <div className="sheet-failed-actions">
          <Button disabled={retrying} focusableWhenDisabled onClick={onRetry}>
            Try again
          </Button>
          <CopyDetails
            lines={[
              `Sprite sheet · ${failure}`,
              `Project ${projectId}`,
              `Clip ${sheet.assetId}`,
              `Revision ${sheet.track.revision.revisionId}`,
              `PNG ${sheet.width} × ${sheet.height} px`,
            ]}
          />
        </div>
      </div>
    </div>
  );
}
