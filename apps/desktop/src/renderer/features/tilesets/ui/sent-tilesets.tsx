import type { TilesetRevision } from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { TerrainPanel, TerrainSection } from "./terrain/terrain-parts";

/** The approved Revision whose Godot delivery is asked for, and the ways out
 * of it. */
export interface TilesetPlace {
  assetId: string;
  revision: { revisionId: string; number: number };
  name: string;
  /** The approved picture itself. */
  resultId: string;
  /** Pixel art needs Godot's nearest filter. */
  pixelArt: boolean;
  /** Goes to all tilesets. */
  onLeave: () => void;
  /** Goes back to the tileset, where an old atlas can be rebuilt. */
  onBack: () => void;
}
export type RenderGodot = (place: TilesetPlace) => ReactNode;

interface SentQuery {
  orpc: Pick<CoreQueryUtils, "exports">;
  projectId: string;
  active?: boolean;
}

/** What the Godot project holds of this Asset. */
function useSentTileset(
  { orpc, projectId, active = true }: SentQuery,
  { revision }: TilesetRevision
) {
  const read = useQuery(
    orpc.exports.sentTilesets.queryOptions({
      input: { projectId },
      enabled: active,
      networkMode: "always",
      retry: false,
      // A delivery replaces the screen that asks, so it asks again after one.
      gcTime: 0,
    })
  );
  return {
    ...read,
    sent: read.data?.find(({ assetId }) => assetId === revision.assetId),
  };
}

/** Where the approved set is in Godot, in one line. */
export function SentLine({
  revision,
  ...query
}: SentQuery & { revision: TilesetRevision }) {
  const { sent, isError, isPending } = useSentTileset(query, revision);
  if (sent !== undefined) {
    const older = sent.revision.revisionId !== revision.revision.revisionId;
    return `${sent.resPath} · ${older ? `older set, R${sent.revision.number}` : `R${sent.revision.number}`}`;
  }
  if (isError) {
    return "Can’t be read now";
  }
  return isPending ? "Looking…" : "Not sent yet";
}

/** What the game has of a terrain that was sent before. */
export function SentTerrain({
  revision,
  approving = false,
  ...query
}: SentQuery & {
  revision: TilesetRevision;
  /** A newer atlas is on screen and waits for its approval. */
  approving?: boolean;
}) {
  const { sent } = useSentTileset(query, revision);
  if (sent === undefined) {
    return null;
  }
  const older =
    approving || sent.revision.revisionId !== revision.revision.revisionId;
  return (
    <TerrainPanel
      title="Godot"
      badge={older ? "Older atlas" : "This atlas"}
      tone={older ? "muted" : "success"}
    >
      <TerrainSection>
        {older ? (
          <p>
            Your game still uses the atlas you sent before.{" "}
            {approving
              ? "Approving here does not send the new one."
              : "Send this one when you’re ready."}
          </p>
        ) : (
          <p>You sent this atlas to {sent.resPath}.</p>
        )}
      </TerrainSection>
    </TerrainPanel>
  );
}
