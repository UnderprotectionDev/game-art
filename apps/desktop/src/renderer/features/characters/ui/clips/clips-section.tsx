import type { ClipTarget, Facing } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Kbd } from "@gameartcraft/ui/components/kbd";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { PlusIcon } from "lucide-react";
import { useRef, useState } from "react";
import type { ReactNode } from "react";

import { acceptsShortcuts } from "../../../../shortcuts";
import { PlayerBar } from "../stage/player-bar";
import { usePreviewStep } from "../stage/use-preview-player";
import { rejectedIn } from "../views/view-tiles";
import {
  cameraWords,
  facingRing,
  facingsOf,
  facingWords,
  newPlan,
} from "../views/view-words";
import type { DirectionCount } from "../views/view-words";
import { countWord } from "../views/views-action";
import { DirectionCountChoice } from "../views/views-count";
import { CompassGrid } from "../views/views-grid";
import { facingAfterKey } from "../views/views-keys";
import { colorWords, Waiting } from "../views/views-section";
import { stateWords } from "../views/views-status";
import { plural } from "./clip-direction";
import type { ClipLaunch } from "./clip-launch";
import { clipId, clipTarget } from "./clip-tiles";
import type { ClipTile } from "./clip-tiles";
import { clipNoun, clipsAction, progressWords } from "./clips-action";
import { ClipCards } from "./clips-cards";
import type { ClipCard } from "./clips-cards";
import {
  presetSettings,
  sendsStep,
  useCharacterClips,
  useTileClips,
} from "./clips-data";
import type { ClipsPlace, ClipsState, DirectedAction } from "./clips-data";
import { ClipsInspector } from "./clips-inspector";
import { ClipTilePicture } from "./clips-picture";
import { useClipsPlayer } from "./clips-player";
import type { ClipsPlayer } from "./clips-player";

import "../views/views.css";
import "./clips.css";

interface ClipsOpeners {
  openClip: (target: ClipTarget) => void;
  /** Opens Generate for these directions. Nothing is sent yet. */
  onMakeClips: (launch: ClipLaunch) => void;
  /** Opens the review of one clip in Jobs. */
  onReview: (jobId: string, resultId: string) => void;
  onOpenViews: () => void;
  /** Opens the color match of one direction. */
  onMatchColours: (clip: { action: string; facing: Facing }) => void;
  /** Opens the delivery of every direction of this action. */
  onDeliver?: (action: string) => void;
}

/** Clips of the character that belong to no direction. */
export interface OtherClips {
  count: number;
  /** The one that plays. */
  stage: ReactNode;
  /** All of them, with their own actions. */
  list: ReactNode;
}

/** What the section shows: an action, or the clips without a direction. */
export type ClipsPick = { action: string } | "others";

type Ready = Extract<ClipsState, { state: "ready" }>;
const othersId = "others";
const actionId = (name: string) => `action:${name}`;

/** What a character without any direction clip starts with. */
const firstWalk: DirectedAction = {
  name: "Walk",
  settings: presetSettings("Walk"),
  tiles: new Map(
    facingRing.map((facing) => [facing, { state: "missing", facing }])
  ),
};

/** The clips of the views: the action that was open, or the first one. */
export const clipsOfViews = (pick: ClipsPick | undefined): ClipsPick =>
  typeof pick === "object" ? pick : { action: firstWalk.name };

const emptyWords: Partial<Record<ClipTile["state"], string>> = {
  missing: "Not made yet",
  making: "Codex is drawing this clip",
  failed: "No clip arrived",
  approved: "Can’t show the clip",
};

function together({ clips, lead, even }: ClipsPlayer, loading: boolean) {
  if (lead === undefined) {
    return loading ? "Opening the clips…" : "Nothing plays yet";
  }
  if (clips.size === 1) {
    return "One direction so far";
  }
  return even
    ? `All ${countWord(clips.size)} step together`
    : "Shorter clips wait for the longest";
}

/** The step every direction stands on, in the middle of the compass. */
function StepCounter({
  player,
  loading,
}: {
  player: ClipsPlayer;
  loading: boolean;
}) {
  const step = usePreviewStep(player);
  const { lead } = player;
  return (
    <div className="clips-steps">
      {lead !== undefined && (
        <>
          <strong>
            {step} / {lead.playing.length}
          </strong>
          <span className="clips-step-bars" aria-hidden="true">
            {lead.playing.map(({ id }, index) => (
              <i key={id} data-current={index + 1 === step} />
            ))}
          </span>
        </>
      )}
      <p>{together(player, loading)}</p>
    </div>
  );
}

/** Controls that use the arrow keys themselves. */
const ownsArrows =
  'input, textarea, select, [role="switch"], [role="toolbar"], [data-slot="toggle-group"]';

/** One action in every direction, on one clock. */
function DirectedMatrix({
  place,
  ready,
  action,
  count,
  selected,
  onSelect,
  active,
  referenceLimit,
  renderHead,
  openers,
}: {
  place: ClipsPlace;
  ready: Ready;
  action: DirectedAction;
  count: DirectionCount;
  selected: Facing;
  onSelect: (facing: Facing) => void;
  active: boolean;
  referenceLimit?: number;
  renderHead: (target: ClipTarget | undefined) => ReactNode;
  openers: ClipsOpeners;
}) {
  const { character, viewTiles, jobIds, jobsProblem } = ready;
  const { name, tiles, settings } = action;
  const surface = useRef<HTMLElement>(null);
  const facings = facingsOf(count);
  const all = useTileClips(place, tiles);
  const readings = new Map(
    [...all].filter(([facing]) => facings.includes(facing))
  );
  const player = useClipsPlayer({
    readings,
    loops: settings.plays === "loop",
    active,
    surface,
  });
  const {
    onReview: handleReview,
    onOpenViews: handleOpenViews,
    onMatchColours,
    onDeliver,
  } = openers;
  const tile = tiles.get(selected) ?? { state: "missing", facing: selected };
  const plan = character.plan ?? newPlan;
  const pick = (key: string) => (event: KeyboardEvent) => {
    const next = facingAfterKey(selected, key, facings);
    if (
      next !== undefined &&
      !(event.target instanceof Element && event.target.closest(ownsArrows))
    ) {
      event.preventDefault();
      onSelect(next);
    }
  };
  useHotkeys(
    (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"] as const).map(
      (hotkey) => ({
        hotkey,
        callback: pick(hotkey),
        options: { preventDefault: false },
      })
    ),
    {
      enabled: () => active && acceptsShortcuts(surface.current),
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      conflictBehavior: "allow",
    }
  );
  return (
    <div className="views-layout">
      <section
        className="views-main clips-main"
        aria-label={`${name} by direction`}
        ref={surface}
      >
        {renderHead(clipTarget(tile))}
        <CompassGrid
          className="clips-grid"
          tiles={tiles}
          facings={facings}
          selected={selected}
          onSelect={onSelect}
          id={(facing) => {
            const other = tiles.get(facing);
            return other ? clipId(other) : "";
          }}
          middle={
            <StepCounter
              player={player}
              loading={[...readings.values()].some(
                ({ state }) => state === "loading"
              )}
            />
          }
          renderPicture={(facing) => (
            <ClipTilePicture
              reading={readings.get(facing)}
              clip={player.clips.get(facing)}
              player={player}
              box={166.4}
              label=""
              empty={emptyWords[tiles.get(facing)?.state ?? "missing"]}
            />
          )}
        />
        <PlayerBar
          player={player}
          hint={
            <span className="clips-hint">
              <Kbd aria-hidden="true">←</Kbd>
              <Kbd aria-hidden="true">→</Kbd>
              pick a direction
            </span>
          }
        />
        <Waiting
          tiles={facingRing.flatMap((facing) => tiles.get(facing) ?? [])}
          jobIds={jobIds}
          jobsProblem={jobsProblem}
          noun={clipNoun}
          onOpenReview={handleReview}
        />
      </section>
      <output className="sr-only">
        {facingWords[selected].name}, {stateWords[tile.state].toLowerCase()}
      </output>
      <ClipsInspector
        place={place}
        action={name}
        plan={plan}
        pixels={character.targetSize.width}
        tile={tile}
        tiles={tiles}
        view={viewTiles.get(selected)}
        reading={all.get(selected)}
        player={player}
        next={clipsAction(tiles, viewTiles, selected, count, jobIds)}
        jobsUnread={jobsProblem !== undefined}
        steps={sendsStep(referenceLimit)}
        onMake={(launch) => {
          openers.onMakeClips({
            characterAssetId: character.characterAssetId,
            action: name,
            ...launch,
          });
        }}
        onOpenReview={handleReview}
        onOpenViews={handleOpenViews}
        deliver={
          onDeliver &&
          facings.every((facing) => tiles.get(facing)?.state === "approved")
            ? {
                label: `Deliver ${facings.length} ${plural(name.toLowerCase())}…`,
                handleOpen: () => {
                  onDeliver(name);
                },
              }
            : undefined
        }
        onMatchColours={() => {
          onMatchColours({ action: name, facing: selected });
        }}
      />
    </div>
  );
}

/** The direction that needs the user first. */
function firstFacing(
  { tiles }: DirectedAction,
  facings: readonly Facing[]
): Facing {
  const having = (fits: (tile: ClipTile) => boolean) =>
    facings.find((facing) => {
      const tile = tiles.get(facing);
      return tile !== undefined && fits(tile);
    });
  return (
    having(({ state }) => state === "rejected") ??
    having(({ state }) => state === "inReview") ??
    having((tile) => rejectedIn(tile) !== undefined) ??
    "s"
  );
}

function ReadyClips({
  place,
  ready,
  others,
  notices,
  pick,
  onPick,
  active,
  referenceLimit,
  openers,
}: {
  place: ClipsPlace;
  ready: Ready;
  others: OtherClips;
  notices: ReactNode;
  pick?: ClipsPick;
  onPick: (pick: ClipsPick) => void;
  active: boolean;
  referenceLimit?: number;
  openers: ClipsOpeners;
}) {
  const pressedCardRef = useRef(false);
  const { character, viewTiles, damaged } = ready;
  const [pickedCount, setPickedCount] = useState<DirectionCount>();
  const [picked, setPicked] = useState<Facing>();
  const count = pickedCount ?? ready.startingCount;
  const facings = facingsOf(count);
  const actions = ready.actions.length > 0 ? ready.actions : [firstWalk];
  const action =
    actions.find(
      ({ name }) => typeof pick === "object" && name === pick.action
    ) ??
    actions[0] ??
    firstWalk;
  const selected =
    picked !== undefined && facings.includes(picked)
      ? picked
      : firstFacing(action, facings);
  const onOthers =
    others.count > 0 &&
    (pick === "others" || (pick === undefined && ready.actions.length === 0));
  const { width, height } = character.targetSize;
  const cards: ClipCard[] = [
    {
      id: "views",
      title: "Views",
      detail: progressWords(viewTiles, count),
      tiles: viewTiles,
      onPick: openers.onOpenViews,
    },
    ...actions.map(({ name, tiles }) => ({
      id: actionId(name),
      title: name,
      detail: progressWords(tiles, count),
      tiles,
      onPick: () => {
        setPicked(undefined);
        onPick({ action: name });
      },
    })),
    ...(others.count > 0
      ? [
          {
            id: othersId,
            title: "Other clips",
            detail: `${others.count} without a direction`,
            onPick: () => {
              onPick("others");
            },
          },
        ]
      : []),
  ];
  const newAction = (
    <Button
      variant="secondary"
      size="compact"
      aria-label="New action"
      title="New action"
      onClick={() => {
        openers.onMakeClips({
          characterAssetId: character.characterAssetId,
          facings: facings.filter(
            (facing) => viewTiles.get(facing)?.state === "approved"
          ),
        });
      }}
    >
      <PlusIcon aria-hidden="true" />
      <span className="max-[1400px]:hidden">New action</span>
    </Button>
  );
  const row = (
    <ClipCards
      cards={cards}
      selected={onOthers ? othersId : actionId(action.name)}
      count={count}
      pressedRef={pressedCardRef}
    />
  );
  const unread = (
    <>
      {notices}
      {damaged > 0 && (
        <p role="alert" className="clips-unread">
          {damaged === 1
            ? "1 approved clip of this project can’t be read and isn’t shown."
            : `${damaged} approved clips of this project can’t be read and aren’t shown.`}
        </p>
      )}
    </>
  );
  if (onOthers) {
    return (
      <div className="views-layout">
        <section
          className="views-main clips-main"
          aria-label="Clips without a direction"
        >
          <header>
            <div>
              <h2>Other clips</h2>
              <p>They belong to no direction.</p>
            </div>
            <div className="clips-tools">{newAction}</div>
          </header>
          {row}
          {unread}
          <div className="clips-stage">{others.stage}</div>
        </section>
        {others.list}
      </div>
    );
  }
  return (
    <DirectedMatrix
      key={action.name}
      place={place}
      ready={ready}
      action={action}
      count={count}
      selected={selected}
      onSelect={setPicked}
      active={active}
      referenceLimit={referenceLimit}
      openers={openers}
      renderHead={(target) => (
        <>
          <header>
            <div>
              <h2>{action.name}</h2>
              <p title={colorWords(character)}>
                {cameraWords[(character.plan ?? newPlan).camera]} camera,{" "}
                {width} × {height}, {colorWords(character)}
              </p>
            </div>
            <div className="clips-tools">
              {newAction}
              <Button
                variant="secondary"
                size="compact"
                disabled={target === undefined}
                onClick={() => {
                  if (target !== undefined) {
                    openers.openClip(target);
                  }
                }}
              >
                Open in clip editor
              </Button>
              <DirectionCountChoice count={count} onCount={setPickedCount} />
            </div>
          </header>
          {row}
          {unread}
        </>
      )}
    />
  );
}

/** Every action of one character in four or eight directions. */
export function ClipsSection({
  place,
  assetId,
  active,
  others,
  notices,
  pick,
  onPick,
  referenceLimit,
  renderFallback,
  ...openers
}: ClipsOpeners & {
  place: ClipsPlace;
  assetId: string;
  /** False while another page covers the section. */
  active: boolean;
  others: OtherClips;
  /** What went wrong while the card was read. */
  notices: ReactNode;
  /** What is on screen, once the user picked it. */
  pick?: ClipsPick;
  onPick: (pick: ClipsPick) => void;
  referenceLimit?: number;
  /** Shown when the character can't have direction clips. */
  renderFallback: (problem?: {
    message: string;
    retrying: boolean;
    retry: () => void;
  }) => ReactNode;
}) {
  const clips = useCharacterClips(place, assetId, active);
  if (clips.state === "unsupported") {
    return <>{renderFallback()}</>;
  }
  if (clips.state === "error") {
    return <>{renderFallback(clips)}</>;
  }
  return (
    <div className="views-section clips-section" hidden={!active}>
      {clips.state === "loading" ? (
        <output className="views-message">Loading clips…</output>
      ) : (
        <ReadyClips
          place={place}
          ready={clips}
          others={others}
          notices={notices}
          pick={pick}
          onPick={onPick}
          active={active}
          referenceLimit={referenceLimit}
          openers={openers}
        />
      )}
    </div>
  );
}
