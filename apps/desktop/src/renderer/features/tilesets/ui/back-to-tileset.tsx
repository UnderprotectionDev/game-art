import { Button } from "@gameartcraft/ui/components/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";
import { useDraftBoundary } from "../../editor/ui/workspace/draft-guard";
import { tilesetListOptions } from "./tileset-data";
import type { TilesetOpenRequest } from "./tileset-entries";

/** A tileset is approved by its own checks, never as one still image. */
export function BackToTileset({
  label,
  onBack,
}: {
  label: string;
  onBack: () => void;
}) {
  const drafts = useDraftBoundary();
  return (
    <Button
      type="button"
      size="compact"
      className="editor-approve"
      onClick={() => {
        drafts.request(onBack, "tilesets");
      }}
    >
      {label}
    </Button>
  );
}

/** The tileset a picture belongs to, when one is saved. */
export function useTilesetOf(
  tilesets: CoreQueryUtils["tilesets"],
  projectId: string
) {
  const { data } = useQuery(tilesetListOptions(tilesets, projectId));
  return (revisionId: string) =>
    data?.find(({ revisions }) =>
      revisions.some(({ revision }) => revision.revisionId === revisionId)
    );
}

/** For a Revision edited from the Library: the way to the checks of the
 * tileset it belongs to, or nothing for any other picture. */
export function useCheckInTilesets(
  tilesets: CoreQueryUtils["tilesets"],
  projectId: string,
  revisionId: string,
  onOpen: (request: TilesetOpenRequest) => void
) {
  const queries = useQueryClient();
  const list = tilesetListOptions(tilesets, projectId);
  const { data: tilesetId } = useQuery({
    ...list,
    select: (saved) =>
      saved.find(({ revisions }) =>
        revisions.some(({ revision }) => revision.revisionId === revisionId)
      )?.id ?? null,
  });
  return typeof tilesetId === "string" ? (
    <BackToTileset
      label="Check in Tilesets"
      onBack={() => {
        void queries.invalidateQueries({ queryKey: list.queryKey });
        onOpen({ tilesetId, screen: "review" });
      }}
    />
  ) : undefined;
}
