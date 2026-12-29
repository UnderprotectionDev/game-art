import type {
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

/** Whether both views show the right hand in the same place. */
export const sameSides = (a: Facing, b: Facing) =>
  sideOnScreen(a, "right") === sideOnScreen(b, "right");

const placeWords = {
  left: "on the left of the picture",
  right: "on the right of the picture",
  near: "on the side near the player",
  far: "on the far side, partly hidden",
};

/** What the user checks, one at a time. */
export function viewQuestions(
  { facing, plan, characterName }: ViewIntent,
  compared?: Facing
): ViewQuestion[] {
  const carries = plan.equipment.map((carried, index): ViewQuestion => {
    const place = sideOnScreen(facing, carried.side);
    const alike =
      compared !== undefined && sideOnScreen(compared, carried.side) === place;
    return {
      text: carriedQuestion(carried),
      reason: { kind: "equipment", index },
      hint: `It should sit ${placeWords[place]}${alike ? ", as in the approved view" : ""}.`,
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

export interface Neighbour {
  facing: Facing;
  view?: CharacterView;
  /** Steps on the compass. */
  distance: number;
}

/** The picture to compare with on one side: the nearest approved view, then
 * the nearest one in review, then the empty place itself. */
export function neighbour(
  views: readonly CharacterView[],
  facing: Facing,
  side: -1 | 1,
  count: DirectionCount
): Neighbour {
  const from = facingRing.indexOf(facing);
  const places = [1, 2, 3].map((distance): Neighbour => {
    const next = facingRing.at((from + side * distance) % 8) ?? facing;
    return {
      facing: next,
      distance,
      view: views.find((view) => view.facing === next),
    };
  });
  const shown = facingsOf(count);
  return (
    places.find(({ view }) => view?.state === "approved") ??
    places.find(({ view }) => view?.state === "inReview") ??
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

/** The saved view that took this picture's place, if any. */
export function replacement(
  views: CharacterViews | undefined,
  jobs: readonly GenerationJob[],
  job: ViewJob,
  resultId: string
): CharacterView | undefined {
  const saved = views?.views.find(
    ({ facing }) => facing === job.request.view.facing
  );
  if (saved === undefined || saved.state === "approved") {
    return saved;
  }
  const place = (id: string) => jobs.findIndex((item) => item.id === id);
  // The core lists the newest picture; only an older rejection is not one.
  const older =
    saved.state === "rejected" && place(saved.jobId) > place(job.id);
  return saved.resultId === resultId || older ? undefined : saved;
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
