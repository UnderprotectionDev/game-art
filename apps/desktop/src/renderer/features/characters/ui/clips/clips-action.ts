import type { Facing } from "@gameartcraft/contracts";

import type { DecisionTile, ViewTile } from "../views/view-tiles";
import { facingsOf } from "../views/view-words";
import type { DirectionCount } from "../views/view-words";
import { againLaunch, lower, viewsAction } from "../views/views-action";
import type { ViewsAction } from "../views/views-action";
import type { ClipLaunch } from "./clip-launch";
import type { ClipTiles } from "./clip-tiles";

export const clipNoun = { one: "clip", many: "clips" };

export interface ClipsActions {
  action: ViewsAction | { kind: "views"; label: string; caption: string };
  /** The same request for the shown direction alone. */
  alone?: { label: string; launch: Pick<ClipLaunch, "facings" | "note"> };
}

const needsRequest = (state: DecisionTile["state"]) =>
  state === "missing" || state === "rejected" || state === "failed";

const firstView = (facing: Facing) =>
  ({
    kind: "views",
    label: "Open views",
    caption: `A clip starts from its view. Approve the ${lower(facing)} view first.`,
  }) as const;

/** The next step for the shown direction, then for the action. A clip starts
 * from the approved view of its direction, so that view comes first. */
export function clipsAction(
  tiles: ClipTiles,
  views: ReadonlyMap<Facing, ViewTile>,
  selected: Facing,
  count: DirectionCount,
  jobIds: ReadonlySet<string> | undefined
): ClipsActions {
  const ready = (facing: Facing) => views.get(facing)?.state === "approved";
  const tile = tiles.get(selected);
  if (tile !== undefined && needsRequest(tile.state) && !ready(selected)) {
    return { action: firstView(selected) };
  }
  const action = viewsAction(
    new Map(
      [...tiles].filter(
        ([facing, { state }]) => ready(facing) || !needsRequest(state)
      )
    ),
    selected,
    count,
    jobIds,
    clipNoun
  );
  const unready = facingsOf(count).find((facing) => {
    const other = tiles.get(facing);
    return other !== undefined && needsRequest(other.state) && !ready(facing);
  });
  if (action.kind === "none" && unready !== undefined && jobIds) {
    return { action: firstView(unready) };
  }
  if (tile?.state === "approved" && ready(selected)) {
    return {
      action,
      alone: {
        label: `Redo ${lower(selected)} in Generate`,
        launch: againLaunch(tile),
      },
    };
  }
  return action.kind === "make" &&
    action.launch.facings.length > 1 &&
    action.launch.facings.includes(selected)
    ? {
        action,
        alone: {
          label: `Make only ${lower(selected)}`,
          launch: { facings: [selected] },
        },
      }
    : { action };
}

/** "7 of 8 approved, 1 to redo" under an action or the views. */
export function progressWords(
  tiles: ReadonlyMap<Facing, Pick<ViewTile, "state">>,
  count: DirectionCount
) {
  const states = facingsOf(count).map((facing) => tiles.get(facing)?.state);
  const having = (...wanted: ViewTile["state"][]) =>
    states.filter((state) => state !== undefined && wanted.includes(state))
      .length;
  const approved = having("approved");
  const redo = having("rejected", "failed");
  const waiting = having("inReview");
  const making = having("making");
  const approvedWords = `${approved} of ${count} approved`;
  if (approved === count) {
    return approvedWords;
  }
  if (redo > 0) {
    return `${approvedWords}, ${redo} to redo`;
  }
  if (waiting > 0) {
    return `${approvedWords}, ${waiting} in review`;
  }
  if (making > 0) {
    return `${approvedWords}, ${making} being made`;
  }
  return approved === 0 ? "None made yet" : `${approved} of ${count} made`;
}
