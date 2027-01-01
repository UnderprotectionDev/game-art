import type {
  ApproveViewInput,
  CharacterView,
  CharacterViews,
  Facing,
  GenerationJob,
  ViewIntent,
  ViewRejection,
} from "@gameartcraft/contracts";
import { viewErrors, viewErrorSchema } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { QueryClient } from "@tanstack/react-query";

import { slotCandidate } from "../../../jobs/ui/job-view-model";
import type { JobOpenRequest } from "../../../jobs/ui/job-view-model";
import {
  cameraWords,
  carriedQuestion,
  facingQuestions,
  facingRing,
  facingsOf,
} from "./view-words";
import type { DirectionCount } from "./view-words";

export type ViewJob = GenerationJob & {
  request: { view: ViewIntent; referenceRevisionId?: string };
};
export type OpenJob = (
  jobId: string,
  mode?: JobOpenRequest["mode"],
  slotId?: string
) => void;

export const isViewJob = (job: GenerationJob): job is ViewJob =>
  job.request.view !== undefined;

export function viewErrorCode(error: unknown) {
  return viewErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  ).data;
}

/** A figure that is cut off stays cut off. Asking again would only put
 * "Loading…" back on screen each time the window gets the focus. */
const askAgain = ({ state }: { state: { error: unknown } }) =>
  viewErrorCode(state.error) !== "VIEW_FRAME_INVALID";

export const viewPreviewReads = {
  networkMode: "always",
  retry: false,
  refetchOnWindowFocus: askAgain,
  refetchOnReconnect: askAgain,
  retryOnMount: askAgain,
} as const;

export function viewErrorMessage(error: unknown, fallback: string) {
  const code = viewErrorCode(error);
  return code === undefined ? fallback : viewErrors[code].message;
}

const affected = new Set(["characters", "library", "libraryNotes", "projects"]);

/** Reads everything again that an approved or rejected view changes. */
export async function refreshAfterDecision(queries: QueryClient) {
  await queries.invalidateQueries({
    // A key's path ends with its router and procedure.
    predicate: ({ queryKey: [path] }) =>
      Array.isArray(path) && affected.has(String(path.at(-2))),
  });
}

export interface ViewQuestion {
  text: string;
  reason: ViewRejection["reason"];
  hint?: string;
}

/** Where the side of the character shows on the screen. */
function sideOnScreen(facing: Facing, side: "left" | "right") {
  if (facing === "e" || facing === "w") {
    return (facing === "e") === (side === "right") ? "near" : "far";
  }
  const fromBehind = facing.startsWith("n");
  return fromBehind === (side === "right") ? "right" : "left";
}

/** Whether both show the right hand in the same place. */
const sameSides = (a: Facing, b: Facing) =>
  sideOnScreen(a, "right") === sideOnScreen(b, "right");

/** Puts the approved neighbour first whose equipment is easiest to compare. */
export const bestComparison =
  (facing: Facing) =>
  (
    a: { item: { facing: Facing }; distance: number },
    b: { item: { facing: Facing }; distance: number }
  ) =>
    Number(sameSides(b.item.facing, facing)) -
      Number(sameSides(a.item.facing, facing)) || a.distance - b.distance;

const placeWords = {
  left: "on the left",
  right: "on the right",
  near: "on the side near the player",
  far: "on the far side, partly hidden",
};

/** Names the approved clip that shows it, when there is one. */
function placeHint(
  place: keyof typeof placeWords,
  alike: boolean,
  clip: string | undefined
) {
  if (alike && clip !== undefined) {
    return `It should sit ${placeWords[place]}, as in the ${clip}.`;
  }
  const picture =
    place === "left" || place === "right" ? " of the picture" : "";
  return `It should sit ${placeWords[place]}${picture}${alike ? ", as in the approved view" : ""}.`;
}

/** What the user checks, one at a time. */
export function viewQuestions(
  { facing, plan, characterName }: ViewIntent,
  /** The approved picture beside it. A clip has a name: "north walk". */
  compared?: { facing: Facing; clip?: string }
): ViewQuestion[] {
  const carries = plan.equipment.map((carried, index): ViewQuestion => {
    const place = sideOnScreen(facing, carried.side);
    const alike =
      compared !== undefined &&
      sideOnScreen(compared.facing, carried.side) === place;
    return {
      text: carriedQuestion(carried),
      reason: { kind: "equipment", index },
      hint: placeHint(place, alike, compared?.clip),
    };
  });
  return [
    { text: facingQuestions[facing], reason: { kind: "facing" } },
    {
      text: "Same camera as the rest?",
      reason: { kind: "camera" },
      hint: `Every view of ${characterName} uses the ${cameraWords[plan.camera].toLowerCase()} camera.`,
    },
    ...(carries.length > 0
      ? carries
      : [
          {
            text: "Clothes and equipment as approved?",
            reason: { kind: "equipment", index: 0 },
            hint: `Nothing ${characterName} wears or carries is missing, added or on the other side.`,
          } satisfies ViewQuestion,
        ]),
  ];
}

/** The core accepts an approval only with every answer a yes. */
export const allYes = (
  questions: readonly ViewQuestion[]
): ApproveViewInput["answers"] => ({
  facing: true,
  camera: true,
  equipment: questions
    .filter(({ reason }) => reason.kind === "equipment")
    .map(() => true as const),
});

/** A picture or a clip of one direction. */
export type Compared = Pick<CharacterView, "facing" | "state">;

export interface Neighbour<T extends Compared = CharacterView> {
  facing: Facing;
  item?: T;
  /** Steps on the compass. */
  distance: number;
}

/** What to compare with on one side: the nearest approved item, then the
 * nearest one in review, then the empty place itself. */
export function neighbour<T extends Compared>(
  items: readonly T[],
  facing: Facing,
  side: -1 | 1,
  count: DirectionCount
): Neighbour<T> {
  const from = facingRing.indexOf(facing);
  const places = [1, 2, 3].map((distance): Neighbour<T> => {
    const next = facingRing.at((from + side * distance) % 8) ?? facing;
    return {
      facing: next,
      distance,
      item: items.find((item) => item.facing === next),
    };
  });
  const shown = facingsOf(count);
  return (
    places.find(({ item }) => item?.state === "approved") ??
    places.find(({ item }) => item?.state === "inReview") ??
    places.find((place) => shown.includes(place.facing)) ?? {
      facing,
      distance: 0,
    }
  );
}

/** The other pictures of this direction, newest first. */
function sameDirection(jobs: readonly GenerationJob[], job: ViewJob) {
  const { characterAssetId, facing } = job.request.view;
  return jobs.filter(
    ({ request: { view } }) =>
      view?.characterAssetId === characterAssetId && view.facing === facing
  );
}

/** The rejected picture this one was made to replace. */
export function replacedCandidate(
  jobs: readonly GenerationJob[],
  job: ViewJob,
  setAside: ReadonlySet<string>
) {
  // Jobs are listed newest first.
  const related = sameDirection(jobs, job);
  const older = related.slice(related.findIndex(({ id }) => id === job.id) + 1);
  return older
    .flatMap(({ slots }) => slots.map(slotCandidate))
    .find(
      (candidate) => candidate !== undefined && setAside.has(candidate.resultId)
    );
}

/** The saved view that took this picture's place, if any. The core lists the
 * newest picture of a direction, whichever job drew it. */
export function replacement(
  views: CharacterViews | undefined,
  { facing }: ViewIntent,
  resultId: string,
  /** The list is being read again and may not know this picture yet. */
  reading: boolean
): CharacterView | undefined {
  const saved = views?.views.find((view) => view.facing === facing);
  return saved?.state === "approved" ||
    (!reading && saved?.resultId !== resultId)
    ? saved
    : undefined;
}

/** The next picture of the same character that still needs a decision. */
export function nextReview(
  jobs: readonly GenerationJob[],
  job: ViewJob,
  decided: ReadonlySet<string>
): ViewJob | undefined {
  return jobs.filter(isViewJob).find(
    ({ id, request, slots }) =>
      id !== job.id &&
      request.view.characterAssetId === job.request.view.characterAssetId &&
      slots.some((slot) => {
        const candidate = slotCandidate(slot);
        return candidate !== undefined && !decided.has(candidate.resultId);
      })
  );
}
