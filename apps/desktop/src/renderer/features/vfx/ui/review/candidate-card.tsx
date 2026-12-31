import type { GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useSelector } from "@tanstack/react-store";

import { stageScale } from "../../../animations/store/clip-editor-store";
import { useElapsed } from "../../../animations/ui/clip-clock";
import { useStageMeasure } from "../../../animations/ui/clip-editor/clip-stage";
import { usePixelRatio } from "../../../image-viewer/ui/preview-scale";
import {
  latestAttempt,
  shortCandidateId,
  slotErrorLabel,
  slotExplanation,
  slotName,
} from "../../../jobs/ui/job-view-model";
import { RetrySlotAction } from "../../../jobs/ui/retry-slot";
import type { JobsContext } from "../../../jobs/ui/workspace/types";
import type { EffectClockStore } from "../../store/clock";
import type { Timed } from "../../store/effect";
import type { ReviewStore } from "../../store/review";
import { usePlayedFrame } from "../effect-controls";
import { sheetInvalid } from "../effect-queries";
import { GroundPane, groundNames } from "../ground-pane";
import type { ReviewedEffect } from "./use-effects";

type Slot = GenerationJob["slots"][number];
const noFrames: Timed = [];
const noRoom = { width: 0, height: 0 };

/** Why a drawn Candidate has nothing to play, and what is left. */
function Unplayable({
  name,
  query,
  others,
}: {
  name: string;
  query: ReviewedEffect["query"];
  others: boolean;
}) {
  if (sheetInvalid(query.error)) {
    return (
      <div role="alert">
        <b>{name} can’t be cut into frames</b>
        <p>
          A frame is empty, the art is taller than a frame, or the background
          isn’t one flat colour.
        </p>
        <p>
          The PNG is saved unchanged.
          {others && " The other Candidates still play."}
        </p>
      </div>
    );
  }
  return (
    <div role="alert">
      <b>{name} can’t be read</b>
      <p>{query.error?.message}</p>
      <Button
        size="compact"
        variant="secondary"
        onClick={() => {
          void query.refetch();
        }}
      >
        Try again
      </Button>
    </div>
  );
}

export function CandidateCard({
  effect: { resultId, query },
  note,
  others,
  chosen,
  marked,
  store,
  clock,
  onChoose,
}: {
  effect: ReviewedEffect;
  note?: string;
  /** Another Candidate plays. */
  others: boolean;
  chosen: boolean;
  /** Shows the choice; off while there is only one to choose. */
  marked: boolean;
  store: ReviewStore;
  clock: EffectClockStore;
  onChoose: () => void;
}) {
  const grounds = useSelector(store, (state) =>
    state.checker ? (["checker"] as const) : (["snow", "cave"] as const)
  );
  const stage = useSelector(store, (state) => state.stage);
  const measure = useStageMeasure(store);
  const dpr = usePixelRatio();
  const { data } = query;
  const index = usePlayedFrame(clock, data?.frames ?? noFrames);
  const name = shortCandidateId({ resultId });
  const size = data?.pictureSize ?? 1;
  // A Candidate with the row to itself shows its grounds side by side.
  const beside = grounds.length > 1 && stage.width > stage.height * 1.5;
  const columns = beside ? grounds.length : 1;
  const rows = grounds.length / columns;
  const scale =
    stageScale(
      {
        zoom: "fit",
        stage: { width: stage.width / columns, height: stage.height / rows },
      },
      { width: size, height: size },
      dpr,
      noRoom
    ) / dpr;
  const picture = data?.pictures[data.frames[index]?.picture ?? ""];
  return (
    <fieldset
      className="vfx-card"
      aria-label={name}
      data-chosen={chosen && marked}
    >
      <header>
        <Button
          variant="ghost"
          className="vfx-card-pick"
          aria-pressed={chosen}
          onClick={onChoose}
        >
          {name}
        </Button>
        {note !== undefined && <span>{note}</span>}
        {chosen && marked && (
          <span className="vfx-badge">
            <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            Your choice
          </span>
        )}
      </header>
      {data ? (
        <div className="vfx-card-panes" data-beside={beside} ref={measure}>
          {grounds.map((ground) => (
            <GroundPane
              key={ground}
              ground={ground}
              picture={picture}
              alt={`${name} on ${ground}, F${index + 1}`}
              size={size}
              scale={scale}
              label={groundNames[ground]}
            />
          ))}
        </div>
      ) : (
        <div className="vfx-card-box">
          {query.isError ? (
            <Unplayable name={name} query={query} others={others} />
          ) : (
            <output>Reading {name}…</output>
          )}
        </div>
      )}
    </fieldset>
  );
}

function Drawing({ slot }: { slot: Slot }) {
  const elapsed = useElapsed(latestAttempt(slot)?.startedAt);
  return <b>{elapsed === undefined ? "Drawing" : `Drawing · ${elapsed}`}</b>;
}

/** A Candidate that isn't here yet, or never came. */
export function SlotCard({
  ctx,
  job,
  slot,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
}) {
  const attempt = latestAttempt(slot);
  const drawing =
    slot.status === "running" || slot.status === "candidateAwaitingTurn";
  const waiting = slot.status === "waiting";
  return (
    <fieldset className="vfx-card" aria-label={slotName(slot)}>
      <header>
        <b>{slotName(slot)}</b>
        <span>
          {slot.ordinal} of {job.slots.length}
        </span>
      </header>
      <div
        className="vfx-card-box"
        data-kind={drawing ? "drawing" : slot.status}
      >
        {drawing && <Drawing slot={slot} />}
        {waiting && <b>Waiting</b>}
        {!drawing && !waiting && (
          <div>
            <b>
              {slot.status === "cancelled"
                ? "Stopped"
                : `Not drawn · ${slotErrorLabel(slot)}`}
            </b>
            <p>{slotExplanation(slot, job, ctx.approved)}</p>
            {slot.retryEligible && attempt && (
              <RetrySlotAction
                compact
                jobs={ctx.jobs}
                input={{
                  projectId: ctx.projectId,
                  jobId: job.id,
                  slotId: slot.id,
                  attemptId: attempt.id,
                }}
                slot={slot}
                canGenerate={ctx.canGenerate}
              />
            )}
          </div>
        )}
      </div>
    </fieldset>
  );
}
