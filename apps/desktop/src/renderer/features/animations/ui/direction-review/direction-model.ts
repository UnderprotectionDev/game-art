import {
  clipDirectionErrors,
  clipDirectionErrorSchema,
} from "@gameartcraft/contracts";
import type {
  ActionClips,
  ClipDirection,
  ClipDocument,
  Facing,
  ViewPlan,
  ViewRejection,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";

import type { ViewJobs } from "../../../characters/ui/views/view-tiles";
import { carriedLabel } from "../../../characters/ui/views/view-words";
import { countWord } from "../../../characters/ui/views/views-action";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import { shortCandidateId } from "../../../jobs/ui/job-view-model";
import { directionKey, jobDirection } from "../clip-direction";

type DirectionClip = ActionClips["clips"][number];
type Approved = NonNullable<DirectionClip["approved"]>;
type Pending = NonNullable<DirectionClip["pending"]>;

/** One direction as its neighbours see it. A redraw keeps its approved clip. */
export type ClipItem = { facing: Facing } & (
  | { state: "approved"; clip: Approved }
  | { state: "inReview" | "rejected"; clip: Pending }
);

export const clipItems = (clips: readonly DirectionClip[]): ClipItem[] =>
  clips.flatMap(({ facing, approved, pending }): ClipItem[] => {
    if (approved) {
      return [{ facing, state: "approved", clip: approved }];
    }
    return pending ? [{ facing, state: pending.state, clip: pending }] : [];
  });

export const revisionLabel = ({ assetId, revision }: Approved) =>
  `${shortId("A", assetId)}/R${revision.number}`;

export const itemLabel = (item: ClipItem) =>
  item.state === "approved"
    ? revisionLabel(item.clip)
    : shortCandidateId(item.clip);

function reasonWords({ reason }: ViewRejection, plan: ViewPlan) {
  if (reason.kind !== "equipment") {
    return reason.kind === "facing" ? "direction" : "camera";
  }
  const carried = plan.equipment[reason.index];
  return carried === undefined
    ? "equipment"
    : carriedLabel(carried).toLowerCase();
}

/** What an approval puts out of use. */
export function replacedWords(clip: DirectionClip | undefined) {
  const { approved, pending } = clip ?? {};
  const replaced = pending?.state === "inReview" ? pending.replaces : undefined;
  return [
    ...(replaced
      ? [
          `${shortCandidateId(replaced)}, ${
            replaced.rejection
              ? `rejected for ${reasonWords(replaced.rejection, replaced.plan)}`
              : "set aside"
          }`,
        ]
      : []),
    ...(approved ? [`${revisionLabel(approved)}, approved`] : []),
  ];
}

/** What an approval leaves alone. */
export function othersWords(clips: readonly ClipItem[], facing: Facing) {
  const others = clips.filter(
    (item) => item.state === "approved" && item.facing !== facing
  ).length;
  if (others === 0) {
    return "No other clip changes.";
  }
  return others === 1
    ? "The other clip does not change."
    : `The other ${countWord(others)} clips do not change.`;
}

/** The job that draws this direction now, if any. */
export const drawingJob = (
  jobs: ViewJobs,
  direction: ClipDirection
): string | undefined =>
  jobs.find((job) => {
    const drawn = jobDirection(job);
    return (
      job.canCancel &&
      drawn !== undefined &&
      directionKey(drawn) === directionKey(direction)
    );
  })?.id;

/** The clip on screen: what was approved, or what waits for a decision. */
export const reviewedTrack = ({ base, edit }: ClipDocument) =>
  base.revision === null ? edit : base;

/** An edit or a redrawn frame makes the given answers about another clip. */
export const reviewedSubject = (document: ClipDocument) =>
  [
    document.version,
    ...reviewedTrack(document).frames.map(({ picture }) => picture),
  ].join(" ");

export function clipReviewErrorCode(error: unknown) {
  return clipDirectionErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  ).data;
}

export function clipReviewErrorMessage(error: unknown, fallback: string) {
  const code = clipReviewErrorCode(error);
  return code === undefined ? fallback : clipDirectionErrors[code].message;
}
