import { motionSettings } from "@gameartcraft/contracts";
import type { Facing, GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import type { ReactNode, RefObject } from "react";

import { acceptsShortcuts, clipShortcuts } from "../../../../shortcuts";
import {
  bestComparison,
  neighbour,
} from "../../../characters/ui/views/view-review-model";
import type { Neighbour } from "../../../characters/ui/views/view-review-model";
import {
  NeighbourCard,
  NewCard,
} from "../../../characters/ui/views/view-review-pictures";
import { startingCount } from "../../../characters/ui/views/view-tiles";
import { facingWords } from "../../../characters/ui/views/view-words";
import { shortCandidateId } from "../../../jobs/ui/job-view-model";
import type { Slot } from "../../../jobs/ui/job-view-model";
import { FocusHeader } from "../../../jobs/ui/workspace/job-detail";
import type { JobsContext } from "../../../jobs/ui/workspace/types";
import { actionTitle, clipWords } from "../clip-direction";
import { keepsSpace } from "../clip-editor/clip-keys";
import { clipQuery } from "../clip-editor/use-clip-document";
import { ClosedDecision, OpenDecision } from "./direction-decision";
import { DirectionFrames } from "./direction-frames";
import type { FrameRow } from "./direction-frames";
import {
  clipReviewErrorMessage,
  itemLabel,
  revisionLabel,
} from "./direction-model";
import type { ClipItem } from "./direction-model";
import {
  DirectionPlayerBar,
  placeClips,
  PlayingClip,
  PlayingCrop,
  useDirectionPlayback,
} from "./direction-playback";
import type { DirectionPlayer, PlacedClip } from "./direction-playback";
import { useDirectionReview } from "./use-direction-review";
import type {
  DirectionReviewModel,
  ReviewCore,
  ReviewedClip,
} from "./use-direction-review";

import "../../../characters/ui/stage/character-stage.css";
import "../../../characters/ui/views/view-review.css";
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
        {clipReviewErrorMessage(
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

/** Space plays and pauses while the review is on screen. */
function usePlayKey(
  surface: { current: HTMLElement | null },
  player: DirectionPlayer
) {
  useHotkeys(
    [
      {
        hotkey: clipShortcuts.play,
        callback: (event) => {
          if (!keepsSpace(event)) {
            event.preventDefault();
            player.transport.toggle();
          }
        },
        options: { preventDefault: false },
      },
    ],
    {
      enabled: () => acceptsShortcuts(surface.current),
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      conflictBehavior: "allow",
    }
  );
}

function lengthWords({ track }: PlacedClip) {
  const count = track.frames.filter(({ hidden }) => !hidden).length;
  return `${count} ${count === 1 ? "frame" : "frames"}, ${track.lengthMs} ms`;
}

const { width, height } = motionSettings.targetSize;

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
  return (
    <section
      ref={surface}
      className="jobs-focus view-review direction-review"
      aria-label="Direction clip review"
      data-result-id={clip.resultId}
    >
      <FocusHeader
        job={job ?? { id: clip.jobId }}
        meta={`Animation · ${width} × ${height}`}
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
  const player = useDirectionPlayback(fresh.track);
  const surface = useRef<HTMLDivElement>(null);
  usePlayKey(surface, player);
  const { playback } = player;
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
            playback={playback}
            name={`${facingWords[item.facing].name} ${action}`}
          />
        );
      }}
    </NeighbourCard>
  );
  const crops = [
    {
      label: `New ${facingWords[facing].short}`,
      picture: <PlayingCrop clip={fresh} playback={playback} />,
    },
    ...(compared !== undefined && comparison !== undefined
      ? [
          {
            label: `Approved ${facingWords[compared.facing].short}`,
            picture: (
              <PlayingCrop clip={place(comparison)} playback={playback} />
            ),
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
                  playback={playback}
                  name={`New ${clipWords(facing, action)}`}
                />
              ),
            }}
          />
          {neighbourCard(places[1])}
        </ol>
        <DirectionPlayerBar player={player} />
        <DirectionFrames rows={rows} playback={playback} />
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
