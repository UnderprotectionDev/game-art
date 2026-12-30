import type {
  ActionClips,
  ClipTarget,
  DirectionClip,
  Facing,
} from "@gameartcraft/contracts";

import { shortId } from "../../../editor/ui/workspace/editor-env";
import { undecidedTile } from "../views/view-tiles";
import type { DecisionTile, JobTile, ViewJobs } from "../views/view-tiles";
import { nearestFacing } from "../views/views-rejected";

type ApprovedClip = NonNullable<DirectionClip["approved"]>;
type PendingClip = NonNullable<DirectionClip["pending"]> & { facing: Facing };

/** What the matrix shows for one facing. A redraw of an approved direction
 * still has the approved clip. */
export type ClipTile =
  | (Extract<DecisionTile, { state: "approved" }> & { approved: ApprovedClip })
  | ((JobTile | PendingClip) & { approved?: ApprovedClip });
export type ClipTiles = ReadonlyMap<Facing, ClipTile>;

/** A redraw on its way or in review shows first. One that was rejected or that
 * failed leaves the approved clip in its place. */
export function clipTile(
  clips: ActionClips["clips"],
  /** The jobs of this direction, newest first. */
  jobs: ViewJobs,
  facing: Facing,
  reading: boolean
): ClipTile {
  const clip = clips.find((item) => item.facing === facing);
  const approved = clip?.approved ?? undefined;
  const saved = clip?.pending ? { ...clip.pending, facing } : undefined;
  const tile = undecidedTile(
    saved,
    jobs,
    facing,
    reading && approved === undefined
  );
  if (approved === undefined) {
    return tile;
  }
  return tile.state === "making" || tile.state === "inReview"
    ? { ...tile, approved }
    : {
        state: "approved",
        facing,
        approved,
        ...(saved?.state === "rejected" && { rejected: saved }),
      };
}

/** The clip a tile plays. */
export function clipTarget(tile: ClipTile): ClipTarget | undefined {
  if (tile.state === "inReview" || tile.state === "rejected") {
    return { kind: "candidate", jobId: tile.jobId, resultId: tile.resultId };
  }
  return tile.approved && { kind: "asset", assetId: tile.approved.assetId };
}

export function clipId(tile: ClipTile) {
  switch (tile.state) {
    case "approved": {
      const { assetId, revision } = tile.approved;
      return `${shortId("A", assetId)}/R${revision.number}`;
    }
    case "inReview":
    case "rejected": {
      return shortId("C", tile.resultId);
    }
    case "making":
    case "failed": {
      return shortId("J", tile.jobId);
    }
    case "missing": {
      return "";
    }
    default: {
      return tile satisfies never;
    }
  }
}

/** The frame a request sends for its step. */
const stepFrame = 3;

export interface ClipStep {
  facing: Facing;
  approved: ApprovedClip;
  frame: number;
}

/** Another approved direction of the action, whose frame gives the step. */
export function clipStep(
  tiles: ClipTiles,
  facing: Facing
): ClipStep | undefined {
  const near = nearestFacing(
    facing,
    (other) => tiles.get(other)?.approved !== undefined
  );
  const approved = near && tiles.get(near)?.approved;
  return approved === undefined
    ? undefined
    : {
        facing: near ?? facing,
        approved,
        frame: Math.min(stepFrame, approved.revision.frames),
      };
}
