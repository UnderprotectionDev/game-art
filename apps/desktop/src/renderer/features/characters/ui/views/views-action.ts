import type { Facing } from "@gameartcraft/contracts";

import type { ViewLaunch } from "./view-launch";
import { rejectedIn } from "./view-tiles";
import type { DecisionTile } from "./view-tiles";
import {
  diagonalFacings,
  facingsOf,
  facingWords,
  rejectionWords,
} from "./view-words";
import type { DirectionCount } from "./view-words";

const countWords = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
];

export const countWord = (count: number) => countWords[count] ?? `${count}`;

/** What the directions are pictures of. */
export interface ActionNoun {
  one: string;
  many: string;
}
export const viewNoun: ActionNoun = { one: "view", many: "views" };

export type ViewsAction = { label?: string; caption: string } & (
  | { kind: "make"; launch: Pick<ViewLaunch, "facings" | "note"> }
  | { kind: "review"; jobId: string; resultId: string }
  | { kind: "setAside"; resultId: string }
  | { kind: "none" }
);

export const lower = (facing: Facing) => facingWords[facing].name.toLowerCase();

/** A new request of one direction, with the reason its last picture was
 * rejected for. */
export function againLaunch(
  tile: DecisionTile
): Pick<ViewLaunch, "facings" | "note"> {
  const { rejection, plan } = rejectedIn(tile) ?? {};
  return {
    facings: [tile.facing],
    ...(rejection &&
      plan && {
        note: [`${rejectionWords(rejection, plan)}.`, rejection.note]
          .join(" ")
          .trim(),
      }),
  };
}

function redo(
  tile: Extract<DecisionTile, { state: "rejected" }>,
  approved: number
): ViewsAction {
  let caption = "Nothing is sent yet.";
  if (approved === 1) {
    caption += " The other one stays.";
  } else if (approved > 1) {
    caption += ` The other ${countWord(approved)} stay.`;
  }
  return {
    kind: "make",
    label: `Redo ${lower(tile.facing)} in Generate`,
    caption,
    launch: againLaunch(tile),
  };
}

function review(
  tile: Extract<DecisionTile, { state: "inReview" }>,
  jobIds: ReadonlySet<string> | undefined
): ViewsAction {
  if (jobIds === undefined) {
    return {
      kind: "none",
      caption: "It can’t be reviewed while the jobs can’t be read.",
    };
  }
  if (!jobIds.has(tile.jobId)) {
    return {
      kind: "setAside",
      label: `Set ${lower(tile.facing)} aside`,
      caption:
        "Its job is not on this computer, so it can’t be reviewed here. Set it aside to make it again.",
      resultId: tile.resultId,
    };
  }
  return {
    kind: "review",
    label: `Review ${lower(tile.facing)} in Jobs`,
    caption: "Check the direction and equipment there.",
    jobId: tile.jobId,
    resultId: tile.resultId,
  };
}

function makeLabel(
  facings: readonly Facing[],
  started: boolean,
  { many }: ActionNoun
) {
  const [first] = facings;
  if (facings.length === 1 && first !== undefined) {
    return `Make ${lower(first)} in Generate`;
  }
  if (
    facings.length === diagonalFacings.length &&
    facings.every((facing) => diagonalFacings.includes(facing))
  ) {
    return `Make the ${facings.length} diagonals in Generate`;
  }
  return started
    ? `Make ${facings.length} missing ${many} in Generate`
    : `Make ${facings.length} ${many} in Generate`;
}

/** Every direction on show that still needs a picture, when the next step makes
 * only some of them. */
export function openFacings(
  tiles: ReadonlyMap<Facing, DecisionTile>,
  count: DirectionCount,
  action: ViewsAction
): Facing[] {
  const open = facingsOf(count).filter((facing) => {
    const state = tiles.get(facing)?.state;
    return state === "rejected" || state === "failed" || state === "missing";
  });
  return action.kind === "make" && open.length > action.launch.facings.length
    ? open
    : [];
}

/** The one thing to do next: first for the shown direction, then the set. */
export function viewsAction(
  tiles: ReadonlyMap<Facing, DecisionTile>,
  selected: Facing,
  count: DirectionCount,
  /** The jobs of this computer; undefined while they can't be read. */
  jobIds: ReadonlySet<string> | undefined,
  noun: ActionNoun = viewNoun
): ViewsAction {
  const all = [...tiles.values()];
  const approved = all.filter(({ state }) => state === "approved").length;
  const tile = tiles.get(selected);
  if (tile?.state === "rejected") {
    return redo(tile, approved);
  }
  if (tile?.state === "inReview") {
    return review(tile, jobIds);
  }
  const stays =
    approved > 0
      ? `Your approved ${noun.many} stay as they are.`
      : "Nothing is sent yet.";
  if (tile?.state === "failed") {
    return {
      kind: "make",
      label: `Retry ${lower(selected)} in Generate`,
      caption: stays,
      launch: againLaunch(tile),
    };
  }
  const missing = (facings: readonly Facing[]) =>
    facings.filter((facing) => tiles.get(facing)?.state === "missing");
  const make = (facings: readonly Facing[]): ViewsAction => ({
    kind: "make",
    label: makeLabel(
      facings,
      all.some(({ state }) => state !== "missing"),
      noun
    ),
    caption: stays,
    launch: { facings },
  });
  const shown = facingsOf(count);
  const wanted = missing(shown);
  if (wanted.length > 0) {
    return make(wanted);
  }
  const again = shown.find((facing) => {
    const state = tiles.get(facing)?.state;
    return state === "rejected" || state === "failed";
  });
  if (again !== undefined) {
    return viewsAction(tiles, again, count, jobIds, noun);
  }
  const diagonals = missing(diagonalFacings);
  if (diagonals.length > 0) {
    return make(diagonals);
  }
  const waiting = all.find((other) => other.state === "inReview");
  if (waiting !== undefined) {
    return review(waiting, jobIds);
  }
  return {
    kind: "none",
    caption:
      approved === all.length
        ? `All ${all.length} ${noun.many} are approved.`
        : `The last ${noun.many} are being made. You can leave this page.`,
  };
}
