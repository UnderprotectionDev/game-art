import type { Facing, GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import type { ReactNode, RefObject } from "react";

import { clipQuery } from "../../../animations/ui/clip-editor/use-clip-document";
import { dimensions } from "../../../generation/ui/components/generation-settings-fields";
import { shortCandidateId } from "../../../jobs/ui/job-view-model";
import type { Slot } from "../../../jobs/ui/job-view-model";
import { FocusHeader } from "../../../jobs/ui/workspace/job-detail";
import type { JobsContext } from "../../../jobs/ui/workspace/types";
import { actionTitle, clipWords } from "../clips/clip-direction";
import { directionErrorMessage } from "../clips/clip-errors";
import { PlayerBar } from "../stage/player-bar";
import { usePreviewPlayer } from "../stage/use-preview-player";
import { bestComparison, neighbour } from "../views/view-review-model";
import type { Neighbour } from "../views/view-review-model";
import { NeighbourCard, NewCard } from "../views/view-review-pictures";
import { startingCount } from "../views/view-tiles";
import { facingWords } from "../views/view-words";
import { ClosedDecision, OpenDecision } from "./direction-decision";
import { DirectionFrames } from "./direction-frames";
import type { FrameRow } from "./direction-frames";
import { itemLabel, revisionLabel } from "./direction-model";
import type { ClipItem } from "./direction-model";
import { placeClips, PlayingClip, PlayingCrop } from "./direction-playback";
import type { PlacedClip } from "./direction-playback";
import { useDirectionReview } from "./use-direction-review";
import type {
  DirectionReviewModel,
  ReviewCore,
  ReviewedClip,
} from "./use-direction-review";

import "../stage/character-stage.css";
import "../views/view-review.css";
import "./direction-review.css";

export interface DirectionReviewProps {
  ctx: JobsContext;
  clip: ReviewedClip;
  /** Missing once the job left the journal. */
  job?: GenerationJob;
  slot?: Slot;
  listing: readonly GenerationJob[];
  notices?: ReactNode;
  back: () => void;
  openJob: (jobId: string, resultId?: string) => void;
  /** Shows the drawn poses, where one can be replaced. */
  openPoses: () => void;
  openDetail?: () => void;
}

/** Every direction the character is made in. */
function useDirectionCount(
  { ctx, characters }: ReviewCore,
  characterAssetId: string,
  items: readonly ClipItem[],
  listing: readonly GenerationJob[]
) {
  const { data } = useQuery(
    characters.views.queryOptions({
      input: { projectId: ctx.projectId, assetId: characterAssetId },
      networkMode: "always",
      retry: false,
    })
  );
  return startingCount(
    {
      characterAssetId,
      views: [...(data?.views ?? []), ...items],
    },
    listing
  );
}

/** Both neighbours, opened, with the approved one to compare with first. */
function useNeighbours(
  { ctx, clips }: ReviewCore,
  items: readonly ClipItem[],
  facing: Facing,
  count: Parameters<typeof neighbour>[3]
) {
  const places = [
    neighbour(items, facing, -1, count),
    neighbour(items, facing, 1, count),
  ] as const;
  const shown = places
    .flatMap(({ item }) =>
      item === undefined || item.state === "rejected" ? [] : [item]
    )
    .filter((item, index, all) => all.indexOf(item) === index);
  const opened = useQueries({
    queries: shown.map((item) =>
      clipQuery(
        clips,
        ctx.projectId,
        item.state === "approved"
          ? { kind: "asset", assetId: item.clip.assetId }
          : {
              kind: "candidate",
              jobId: item.clip.jobId,
              resultId: item.clip.resultId,
            }
      )
    ),
  });
  const openedFor = (item: ClipItem) => opened[shown.indexOf(item)];
  const [compared] = places
    .flatMap(({ item, distance }) =>
      item?.state === "approved" ? [{ item, distance }] : []
    )
    .toSorted(bestComparison(facing));
  return { places, openedFor, compared: compared?.item };
}

function OtherDirections({
  query,
}: {
  query: DirectionReviewModel["action"]["query"];
}) {
  if (query.data !== undefined) {
    return null;
  }
  if (!query.isError) {
    return <output>Loading the other directions…</output>;
  }
  return (
    <div className="view-review-notice" role="alert">
      <p>
        {directionErrorMessage(
          query.error,
          "Could not read the other directions."
        )}
      </p>
      <Button
        type="button"
        variant="secondary"
        size="compact"
        onClick={() => {
          void query.refetch();
        }}
      >
        Try again
      </Button>
    </div>
  );
}

function lengthWords({ track }: PlacedClip) {
  const count = track.frames.filter(({ hidden }) => !hidden).length;
  return `${count} ${count === 1 ? "frame" : "frames"}, ${track.lengthMs} ms`;
}

interface ReviewParts {
  props: DirectionReviewProps;
  core: ReviewCore;
  review: DirectionReviewModel;
}

function DirectionMain({
  props: { clip, job, back, notices },
  review,
  length,
  surface,
  children,
}: Omit<ReviewParts, "core"> & {
  length?: string;
  surface?: RefObject<HTMLDivElement | null>;
  children?: ReactNode;
}) {
  const { view } = clip.direction;
  const size = job?.request.settings?.targetSize;
  return (
    <section
      ref={surface}
      className="jobs-focus view-review direction-review"
      aria-label="Direction clip review"
      data-result-id={clip.resultId}
    >
      <FocusHeader
        job={job ?? { id: clip.jobId }}
        meta={size ? `Animation · ${dimensions(size)}` : "Animation"}
        title={`${actionTitle(clip.direction)}, ${facingWords[view.facing].name.toLowerCase()} only`}
        back={back}
      >
        <p className="view-review-camera">{length}</p>
      </FocusHeader>
      {notices}
      <OtherDirections query={review.action.query} />
      {children}
    </section>
  );
}

function Playing({
  props,
  core,
  review,
  opened,
}: ReviewParts & {
  opened: NonNullable<DirectionReviewModel["opened"]["data"]>;
}) {
  const { clip, listing } = props;
  const { action, view } = clip.direction;
  const { facing } = view;
  const { items, saved } = review.action;
  const count = useDirectionCount(core, view.characterAssetId, items, listing);
  const { places, openedFor, compared } = useNeighbours(
    core,
    items,
    facing,
    count
  );
  const ready = places.flatMap(({ item }) => {
    const data = item === undefined ? undefined : openedFor(item)?.data;
    return data === undefined ? [] : [data];
  });
  const place = placeClips([opened, ...ready]);
  const fresh = place(opened);
  const surface = useRef<HTMLDivElement>(null);
  const player = usePreviewPlayer({
    clips: [opened, ...ready].map((shown) => place(shown).track.frames),
    loops: fresh.track.plays === "loop",
    surface,
  });
  const label =
    review.state === "approved" && saved?.approved
      ? revisionLabel(saved.approved)
      : shortCandidateId(clip);
  const comparison =
    compared === undefined ? undefined : openedFor(compared)?.data;
  const rows: FrameRow[] = [
    { clip: fresh, facing, label, isNew: review.state === "new" },
    ...(compared !== undefined && comparison !== undefined
      ? [
          {
            clip: place(comparison),
            facing: compared.facing,
            label: itemLabel(compared),
            isNew: false,
          },
        ]
      : []),
  ];
  const neighbourCard = (beside: Neighbour<ClipItem>) => (
    <NeighbourCard place={beside} label={itemLabel}>
      {(item) => {
        const query = openedFor(item);
        return query?.data === undefined ? (
          <p>{query?.isError ? "Clip not readable" : "Loading…"}</p>
        ) : (
          <PlayingClip
            clip={place(query.data)}
            player={player}
            name={`${facingWords[item.facing].name} ${action}`}
          />
        );
      }}
    </NeighbourCard>
  );
  const crops = [
    {
      label: `New ${facingWords[facing].short}`,
      picture: <PlayingCrop clip={fresh} player={player} />,
    },
    ...(compared !== undefined && comparison !== undefined
      ? [
          {
            label: `Approved ${facingWords[compared.facing].short}`,
            picture: <PlayingCrop clip={place(comparison)} player={player} />,
          },
        ]
      : []),
  ];
  return (
    <>
      <DirectionMain
        props={props}
        review={review}
        length={lengthWords(fresh)}
        surface={surface}
      >
        <ol
          className="view-review-strip"
          aria-label="New clip and its neighbours"
        >
          {neighbourCard(places[0])}
          <NewCard
            fresh={{
              facing,
              label,
              state: review.state,
              picture: (
                <PlayingClip
                  clip={fresh}
                  player={player}
                  name={`New ${clipWords(facing, action)}`}
                />
              ),
            }}
          />
          {neighbourCard(places[1])}
        </ol>
        <PlayerBar player={player} />
        <DirectionFrames fresh={fresh.track} rows={rows} player={player} />
      </DirectionMain>
      {review.state === "new" && review.replacedBy === undefined ? (
        <OpenDecision
          props={props}
          review={review}
          crops={crops}
          compared={compared?.facing}
        />
      ) : (
        <ClosedDecision props={props} review={review} />
      )}
    </>
  );
}

function Review({
  core,
  ...props
}: DirectionReviewProps & { core: ReviewCore }) {
  const review = useDirectionReview(core, props.clip);
  const parts = { props, core, review };
  const { data } = review.opened;
  if (data !== undefined) {
    return (
      <Playing
        key={data.document.base.revision?.revisionId}
        {...parts}
        opened={data}
      />
    );
  }
  return (
    <>
      <DirectionMain props={props} review={review} />
      {review.state === "new" ? (
        <OpenDecision
          props={props}
          review={review}
          crops={[]}
          compared={undefined}
        />
      ) : (
        <ClosedDecision props={props} review={review} />
      )}
    </>
  );
}

/** One direction's clip, judged next to the ones that are already approved. */
export function DirectionReview(props: DirectionReviewProps) {
  const { characters, clips } = props.ctx;
  return characters === undefined || clips === undefined ? null : (
    <Review
      key={props.clip.resultId}
      {...props}
      core={{ ctx: props.ctx, characters, clips }}
    />
  );
}
