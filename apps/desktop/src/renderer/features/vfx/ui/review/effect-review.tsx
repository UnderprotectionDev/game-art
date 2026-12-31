import { Button } from "@gameartcraft/ui/components/button";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useRef } from "react";

import {
  acceptsShortcuts,
  clipShortcuts,
  editorShortcuts,
} from "../../../../shortcuts";
import { keepsSpace } from "../../../animations/ui/clip-editor/clip-keys";
import {
  jobTitle,
  shortCandidateId,
  shortJobId,
  slotCandidate,
} from "../../../jobs/ui/job-view-model";
import { JobBanners } from "../../../jobs/ui/workspace/job-detail";
import type { DetailProps } from "../../../jobs/ui/workspace/job-detail";
import { showFrame, stepFrame, togglePlay } from "../../store/clock";
import type { EffectClockStore } from "../../store/clock";
import {
  cellPx,
  capitalized,
  colourName,
  plural,
  recipeResult,
  total,
} from "../../store/effect";
import { initialReview } from "../../store/review";
import type { ReviewState } from "../../store/review";
import {
  Choice,
  EffectTransport,
  FrameStrip,
  useEffectClock,
  usePlayedFrame,
} from "../effect-controls";
import type { VfxQueryUtils } from "../effect-queries";
import type { Opening } from "../effect-surface";
import { sceneVariables } from "../ground-pane";
import { CandidateCard, SlotCard } from "./candidate-card";
import { ChoiceSide, SentSide } from "./review-side";
import { useEffects } from "./use-effects";
import type { ReviewedEffect } from "./use-effects";

const together = ["", "", " in both", " in all three"];
const noFrames: readonly { durationMs: number }[] = [];

function ChosenFrames({
  effect: { resultId, query },
  clock,
}: {
  effect: ReviewedEffect;
  clock: EffectClockStore;
}) {
  const { data } = query;
  const selected = usePlayedFrame(clock, data?.frames ?? noFrames);
  if (!data) {
    return null;
  }
  const { frames, pictures, source } = data;
  const rim = total(frames, "rim");
  return (
    <FrameStrip
      title={`${shortCandidateId({ resultId })} frames`}
      note={
        rim > 0 && source.background !== null
          ? `${colourName(source.background)} rim left from the background`
          : "no rim"
      }
      frames={frames.map(({ picture, measure }) => ({
        picture: pictures[picture],
        caption: measure.rim > 0 ? cellPx(measure.rim) : "no rim",
        tone: measure.rim > 0 ? "warning" : undefined,
      }))}
      selected={selected}
      onSelect={(index) => {
        showFrame(clock, frames, index);
      }}
    />
  );
}

function PlayNote({
  clock,
  frames,
  playing,
  live,
}: {
  clock: EffectClockStore;
  frames: readonly { durationMs: number }[];
  playing: readonly ReviewedEffect[];
  live: boolean;
}) {
  const index = usePlayedFrame(clock, frames);
  const [first] = playing;
  const note =
    live && first !== undefined && playing.length === 1
      ? `${shortCandidateId(first)} plays now. The others join when they arrive.`
      : `F${index + 1}${together[playing.length] ?? ` in all ${playing.length}`}`;
  return <EffectTransport clock={clock} frames={frames} note={note} />;
}

/** All Candidates of one effect on the same clock, and what to do next. */
export function EffectReview({
  vfx,
  detail,
  chosen: opened,
  onOpen,
}: {
  vfx: VfxQueryUtils;
  detail: DetailProps;
  /** The Candidate the editor came back from. */
  chosen?: string;
  onOpen: (opening: Opening) => void;
}) {
  const { ctx, job, back } = detail;
  const root = useRef<HTMLElement>(null);
  const store = useCreateStore<ReviewState>({
    ...initialReview,
    chosen: opened,
  });
  const { effects, saved } = useEffects(vfx, ctx.projectId, job);
  const picked = useSelector(store, (state) => state.chosen);
  const checker = useSelector(store, (state) => state.checker);
  const live = job.slots.some(
    ({ status }) =>
      status === "running" ||
      status === "waiting" ||
      status === "candidateAwaitingTurn"
  );
  const chosen =
    effects.find(({ resultId }) => resultId === picked) ?? effects.at(0);
  const playing = effects.filter(({ query }) => query.data !== undefined);
  const frames =
    chosen?.query.data?.frames ?? playing[0]?.query.data?.frames ?? noFrames;
  const loops = job.request.vfx?.plays !== "once";
  const clock = useEffectClock(root, frames, loops);
  const ready = job.slots.flatMap(
    (slot) => slotCandidate(slot)?.resultId ?? []
  );
  const complete = ready.length === job.slots.length;
  useHotkeys(
    [
      {
        hotkey: clipShortcuts.play,
        callback: (event) => {
          if (!keepsSpace(event)) {
            event.preventDefault();
            togglePlay(clock, frames);
          }
        },
      },
      {
        hotkey: clipShortcuts.previousCell,
        callback: () => {
          stepFrame(clock, frames, -1);
        },
      },
      {
        hotkey: clipShortcuts.nextCell,
        callback: () => {
          stepFrame(clock, frames, 1);
        },
      },
      { hotkey: editorShortcuts.back, callback: back },
    ],
    {
      enabled: () => acceptsShortcuts(root.current),
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      preventDefault: false,
      conflictBehavior: "allow",
    }
  );
  const open = (tool: Opening["tool"]) => () => {
    if (chosen) {
      onOpen({ resultId: chosen.resultId, tool });
    }
  };
  const marked = !live || effects.length > 1;
  return (
    <section
      ref={root}
      className="vfx-review"
      aria-label="Effect review"
      style={sceneVariables}
    >
      <div className="vfx-review-stage">
        <header className="vfx-review-header">
          <div>
            <nav aria-label="Location">
              <Button variant="ghost" title="Back to Jobs" onClick={back}>
                Jobs
              </Button>
              <span> › {shortJobId(job)}</span>
            </nav>
            <div className="vfx-review-title">
              <h1>{capitalized(jobTitle(job))}</h1>
              <span>
                {complete
                  ? `${plural(effects.length, "candidate")}${effects.length > 1 ? " · same scale, same clock" : ""}`
                  : `${ready.length} of ${job.slots.length} ready`}
              </span>
            </div>
          </div>
          <code>Grounds</code>
          <Choice
            label="Grounds"
            value={checker ? "checker" : "scenes"}
            options={[
              ["scenes", "Snow + Cave"],
              ["checker", "Checker"],
            ]}
            onChange={(next) => {
              store.setState((state) => ({
                ...state,
                checker: next === "checker",
              }));
            }}
          />
        </header>
        <JobBanners {...detail} />
        {saved.isError && (
          <p className="vfx-warning" role="alert">
            Candidates made on this Mac can’t be read. {saved.error.message}{" "}
            <Button
              variant="link"
              size="sm"
              onClick={() => {
                void saved.refetch();
              }}
            >
              Try again
            </Button>
          </p>
        )}
        <div className="vfx-cards" data-ground={checker ? "checker" : "scenes"}>
          {job.slots.map((slot) => {
            const effect = effects.find(
              ({ resultId }) => resultId === slotCandidate(slot)?.resultId
            );
            return effect ? (
              <CandidateCard
                key={slot.id}
                effect={effect}
                note={live ? "ready" : undefined}
                chosen={effect === chosen}
                marked={marked}
                store={store}
                clock={clock}
                onChoose={() => {
                  store.setState((state) => ({
                    ...state,
                    chosen: effect.resultId,
                  }));
                }}
              />
            ) : (
              <SlotCard key={slot.id} ctx={ctx} job={job} slot={slot} />
            );
          })}
          {effects
            .filter(({ recipe }) => recipe !== undefined)
            .map((effect) => (
              <CandidateCard
                key={effect.resultId}
                effect={effect}
                note={effect.recipe && recipeResult(effect.recipe)}
                chosen={effect === chosen}
                marked={marked}
                store={store}
                clock={clock}
                onChoose={() => {
                  store.setState((state) => ({
                    ...state,
                    chosen: effect.resultId,
                  }));
                }}
              />
            ))}
        </div>
        {frames.length > 0 && (
          <PlayNote
            clock={clock}
            frames={frames}
            playing={playing}
            live={live}
          />
        )}
        {chosen && <ChosenFrames effect={chosen} clock={clock} />}
      </div>
      {live || !chosen ? (
        <SentSide ctx={ctx} vfx={vfx} job={job} ready={ready} />
      ) : (
        <ChoiceSide
          ctx={ctx}
          job={job}
          resultId={chosen.resultId}
          effect={chosen.query.data}
          onClean={open("alpha")}
          onEdit={open("inspect")}
        />
      )}
    </section>
  );
}
