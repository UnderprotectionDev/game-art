import type { GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useRef } from "react";

import { acceptsShortcuts, editorShortcuts } from "../../../../shortcuts";
import {
  jobTitle,
  shortCandidateId,
  shortJobId,
  slotCandidate,
} from "../../../jobs/ui/job-view-model";
import { JobBanners } from "../../../jobs/ui/workspace/job-detail";
import type { DetailProps } from "../../../jobs/ui/workspace/job-detail";
import type { JobsContext } from "../../../jobs/ui/workspace/types";
import { showFrame } from "../../store/clock";
import type { EffectClockStore } from "../../store/clock";
import {
  cellPx,
  noRim,
  capitalized,
  colourName,
  matteColour,
  plural,
  recipeResult,
  rimIsGuess,
  total,
} from "../../store/effect";
import { initialReview } from "../../store/review";
import type { ReviewState } from "../../store/review";
import {
  Choice,
  EffectTransport,
  FrameStrip,
  useClockHotkeys,
  useEffectClock,
  usePlayedFrame,
} from "../effect-controls";
import { sheetInvalid } from "../effect-queries";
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
  const { frames, pictures } = data;
  const matte = matteColour(data);
  const rim = total(frames, "rim");
  // A thick rim can pass for the art, so "no rim" would promise too much.
  const guess = rimIsGuess(data);
  return (
    <FrameStrip
      title={`${shortCandidateId({ resultId })} frames`}
      note={
        rim > 0 && matte !== null
          ? `${colourName(matte)} rim left from the background`
          : `no rim${guess ? " found" : ""}`
      }
      frames={frames.map(({ picture, measure }) => ({
        picture: pictures[picture],
        caption: measure.rim > 0 ? cellPx(measure.rim) : noRim(guess),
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

function decisionNote(
  { approved, setAside }: Pick<JobsContext, "approved" | "setAside">,
  { resultId }: ReviewedEffect
) {
  if (approved.has(resultId)) {
    return "approved";
  }
  return setAside.has(resultId) ? "set aside" : undefined;
}

/** The one that was picked, or the first that still asks for a decision. */
const openedEffect = (
  effects: readonly ReviewedEffect[],
  waiting: readonly ReviewedEffect[],
  picked: string | undefined
) =>
  effects.find(({ resultId }) => resultId === picked) ??
  waiting.at(0) ??
  effects.find(({ query }) => !query.isError) ??
  effects.at(0);

const isLive = (job: GenerationJob) =>
  job.slots.some(
    ({ status }) =>
      status === "running" ||
      status === "waiting" ||
      status === "candidateAwaitingTurn"
  );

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
  const live = isLive(job);
  const waiting = effects.filter(
    (effect) => !effect.query.isError && decisionNote(ctx, effect) === undefined
  );
  const chosen = openedEffect(effects, waiting, picked);
  const playing = effects.filter(({ query }) => query.data !== undefined);
  const frames =
    chosen?.query.data?.frames ?? playing[0]?.query.data?.frames ?? noFrames;
  const loops = job.request.vfx?.plays !== "once";
  const clock = useEffectClock(ctx.active, frames, loops);
  const drawn = effects.filter(({ recipe }) => recipe === undefined);
  const ready = drawn.filter(({ query }) => !query.isError);
  const complete = ready.length === job.slots.length;
  useClockHotkeys(clock, frames, root);
  useHotkeys([{ hotkey: editorShortcuts.back, callback: back }], {
    enabled: () => acceptsShortcuts(root.current),
    ignoreInputs: true,
    ignoreDefaultPrevented: true,
    preventDefault: false,
    conflictBehavior: "allow",
  });
  const choose = (resultId: string) => {
    store.setState((state) => ({ ...state, chosen: resultId }));
  };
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
            Candidates made on this device can’t be read. {saved.error.message}{" "}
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
                note={
                  decisionNote(ctx, effect) ??
                  (live && !effect.query.isError ? "ready" : undefined)
                }
                others={playing.length > 0}
                chosen={effect === chosen}
                marked={marked}
                store={store}
                clock={clock}
                onChoose={() => {
                  choose(effect.resultId);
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
                note={[
                  effect.recipe && recipeResult(effect.recipe),
                  decisionNote(ctx, effect),
                ]
                  .filter((part) => part !== undefined)
                  .join(" · ")}
                others={playing.length > 0}
                chosen={effect === chosen}
                marked={marked}
                store={store}
                clock={clock}
                onChoose={() => {
                  choose(effect.resultId);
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
        <SentSide
          ctx={ctx}
          vfx={vfx}
          job={job}
          drawn={drawn.map(({ resultId }) => resultId)}
        />
      ) : (
        <ChoiceSide
          ctx={ctx}
          job={job}
          resultId={chosen.resultId}
          effect={chosen.query.data}
          invalid={sheetInvalid(chosen.query.error)}
          others={playing.length > 0}
          onDecide={(aside) => {
            // The approved one stays open. A rejected one makes room for the
            // next that still waits.
            const next = aside
              ? waiting.find((effect) => effect !== chosen)
              : undefined;
            choose((next ?? chosen).resultId);
          }}
          onClean={open("alpha")}
          onEdit={open("inspect")}
        />
      )}
    </section>
  );
}
