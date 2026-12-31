import type { ClipTarget } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";

import { clipListQuery } from "../../animations/ui/clip-editor/use-clip-document";
import type { ClipsQueryUtils } from "../../animations/ui/clip-editor/use-clip-document";
import { plural } from "../store/effect";

/** Approved effects. They belong to no character, so no Asset lists them. */
export function EffectLibraryLinks({
  clips,
  projectId,
  open,
}: {
  clips: ClipsQueryUtils;
  projectId: string;
  open: (target: ClipTarget) => void;
}) {
  const { data } = useQuery(clipListQuery(clips, projectId));
  const effects = (data?.clips ?? []).filter(
    ({ origin }) => origin.referenceRevisionId === undefined
  );
  if (effects.length === 0) {
    return null;
  }
  return (
    <nav className="library-sidebar-group" aria-label="Effects">
      <div className="library-sidebar-heading">
        <p>Effects</p>
      </div>
      {effects.map(({ assetId, name, active }) => (
        <Button
          key={assetId}
          variant="ghost"
          size={null}
          className="library-nav-row"
          onClick={() => {
            open({ kind: "asset", assetId });
          }}
        >
          <span>{name}</span>
          <small>{plural(active.frames, "frame")}</small>
        </Button>
      ))}
    </nav>
  );
}
