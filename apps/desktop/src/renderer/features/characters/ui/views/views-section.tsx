import type { CharacterViews, Facing } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useForm, useSelector } from "@tanstack/react-form";
import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";

import { useOnline } from "../../../ai-connection/ui/use-online";
import type { ViewLaunch } from "./view-launch";
import type { DecisionTile, ViewTile } from "./view-tiles";
import {
  cameraWords,
  facingRing,
  facingsOf,
  facingWords,
  newPlan,
} from "./view-words";
import type { DirectionCount } from "./view-words";
import { openFacings, viewNoun, viewsAction } from "./views-action";
import type { ActionNoun, ViewsAction } from "./views-action";
import { DirectionCountChoice } from "./views-count";
import { useCharacterViews } from "./views-data";
import type { ViewsCore, ViewsPlace, ViewsState } from "./views-data";
import { tileId, ViewsGrid } from "./views-grid";
import {
  CameraCard,
  draftPlan,
  EquipmentCard,
  EquipmentEditor,
  FacingCard,
  hasUnnamedItem,
  planDraft,
} from "./views-plan";
import type { PlanDraft } from "./views-plan";
import { RejectedView } from "./views-rejected";
import { ViewStatus } from "./views-status";

import "./views.css";

interface ViewsOpeners {
  /** Opens Generate for these directions. Nothing is sent yet. */
  onMake: (launch: ViewLaunch) => void;
  /** Opens the review of one view in Jobs. */
  onOpenReview: (jobId: string) => void;
  /** Puts a picture away that can't be reviewed on this computer. */
  onSetAside?: (resultId: string) => void;
  /** Opens the actions these views are animated in. */
  onAnimations: () => void;
}

type Ready = Extract<ViewsState, { state: "ready" }>;

export function colorWords({ palette, colors }: CharacterViews) {
  return (
    (palette && `palette ${palette.name}`) ??
    `its own ${colors} ${colors === 1 ? "color" : "colors"}`
  );
}

/** What still happens in Jobs, under the directions. */
export function Waiting({
  tiles,
  jobIds,
  jobsProblem,
  noun = viewNoun,
  onOpenReview,
}: {
  tiles: readonly DecisionTile[];
  noun?: ActionNoun;
  onOpenReview: (jobId: string, resultId: string) => void;
} & Pick<Ready, "jobIds" | "jobsProblem">) {
  const online = useOnline();
  const waiting = tiles.flatMap((tile) =>
    tile.state === "inReview" && jobIds?.has(tile.jobId) === true ? [tile] : []
  );
  const [first] = waiting;
  return (
    <div className="views-waiting">
      {first !== undefined && (
        <p>
          {waiting.length === 1
            ? `${facingWords[first.facing].name} is waiting in Jobs.`
            : `${waiting.length} ${noun.many} are waiting in Jobs.`}
          <button
            type="button"
            onClick={() => {
              onOpenReview(first.jobId, first.resultId);
            }}
          >
            Open Review
            <ChevronRightIcon size={14} aria-hidden="true" />
          </button>
        </p>
      )}
      {jobsProblem && (
        <p role="alert">
          {jobsProblem.message} The {noun.many} on their way are not shown.
          <button
            type="button"
            disabled={jobsProblem.retrying}
            onClick={() => {
              jobsProblem.retry();
            }}
          >
            Try again
          </button>
        </p>
      )}
      {!online && (
        <output>
          You’re offline. You can look and review, but Codex can’t draw new{" "}
          {noun.many}.
        </output>
      )}
    </div>
  );
}

/** Approved directions can move next. A picture in review comes first. */
function NextStep({
  action,
  complete,
  unnamed,
  jobsUnread,
  open,
  onAct,
  onMakeOpen,
  onAnimations,
}: {
  action: ViewsAction;
  /** How many directions one request could still make. */
  open: number;
  onMakeOpen: () => void;
  complete: boolean;
  unnamed: boolean;
  jobsUnread: boolean;
  onAct: () => void;
  onAnimations: () => void;
}) {
  const animates = complete && action.kind !== "review";
  return (
    <footer data-next-step="">
      {animates && <Button onClick={onAnimations}>Animate these views</Button>}
      {action.label !== undefined && (
        <Button
          variant={animates ? "secondary" : "default"}
          disabled={unnamed || (jobsUnread && action.kind === "make")}
          onClick={onAct}
        >
          {action.label}
        </Button>
      )}
      {open > 0 && (
        <Button
          variant="secondary"
          disabled={unnamed || jobsUnread}
          onClick={onMakeOpen}
        >
          Make all {open} in Generate
        </Button>
      )}
      <p>{unnamed ? "Name every item or remove it." : action.caption}</p>
    </footer>
  );
}

/** The shown direction, what every direction shares, and the next step. */
function Inspector({
  place,
  character,
  tiles,
  tile,
  jobsUnread,
  draft,
  onDraft,
  action,
  open,
  onFacing,
  onMake,
  onOpenReview,
  onSetAside,
  complete,
  onAnimations,
}: {
  place: ViewsPlace;
  character: CharacterViews;
  tiles: ReadonlyMap<Facing, ViewTile>;
  tile: ViewTile;
  /** Nothing new can be made while the jobs can't be read. */
  jobsUnread: boolean;
  draft: PlanDraft;
  /** Left out while the camera and equipment are settled. */
  onDraft?: (draft: PlanDraft) => void;
  action: ViewsAction;
  /** The directions one request could still make. */
  open: Facing[];
  /** Every direction on show is approved, so they can move next. */
  complete: boolean;
  onFacing: (facing: Facing) => void;
} & ViewsOpeners) {
  const plan = draftPlan(draft);
  const first = [...tiles.values()].every(({ state }) => state === "missing");
  const unnamed = action.kind === "make" && hasUnnamedItem(plan);
  const change =
    onDraft &&
    ((next: Partial<PlanDraft>) => {
      onDraft({ ...draft, ...next });
    });
  return (
    <aside className="views-inspector" aria-label="View details">
      <div className="views-inspector-body">
        <header>
          <h2>
            {first ? "New views" : `${facingWords[tile.facing].name} view`}
          </h2>
          <span>{tileId(tile)}</span>
        </header>
        {first && (
          <p className="views-intro">
            Every direction shares this camera and what the character carries.
          </p>
        )}
        {tile.state === "rejected" ? (
          <RejectedView
            place={place}
            character={character}
            tiles={tiles}
            tile={tile}
            camera={plan.camera}
          />
        ) : (
          !first && <ViewStatus state={tile.state} />
        )}
        {(tile.state !== "rejected" || change !== undefined) && (
          <CameraCard
            camera={plan.camera}
            onCamera={
              change &&
              ((camera) => {
                change({ camera });
              })
            }
          />
        )}
        {!first && tile.state !== "rejected" && (
          <FacingCard facing={tile.facing} onFacing={onFacing} />
        )}
        {change === undefined ? (
          tile.state !== "rejected" && (
            <EquipmentCard equipment={plan.equipment} />
          )
        ) : (
          <EquipmentEditor
            equipment={draft.equipment}
            onEquipment={(equipment) => {
              change({ equipment });
            }}
          />
        )}
      </div>
      <NextStep
        action={action}
        complete={complete}
        unnamed={unnamed}
        jobsUnread={jobsUnread}
        open={open.length}
        onMakeOpen={() => {
          onMake({
            characterAssetId: character.characterAssetId,
            plan,
            facings: open,
          });
        }}
        onAct={() => {
          if (action.kind === "review") {
            onOpenReview(action.jobId);
          } else if (action.kind === "setAside") {
            onSetAside?.(action.resultId);
          } else if (action.kind === "make") {
            onMake({
              characterAssetId: character.characterAssetId,
              plan,
              ...action.launch,
            });
          }
        }}
        onAnimations={onAnimations}
      />
    </aside>
  );
}

function ReadyViews({
  place,
  views,
  onMake,
  onOpenReview,
  onSetAside,
  onAnimations,
}: {
  place: ViewsPlace;
  views: Ready;
} & ViewsOpeners) {
  const { character, tiles, jobIds, jobsProblem } = views;
  const [pickedCount, setPickedCount] = useState<DirectionCount>();
  const [picked, setPicked] = useState<Facing>();
  const count = pickedCount ?? views.startingCount;
  const facings = facingsOf(count);
  const all = facingRing.flatMap((facing) => tiles.get(facing) ?? []);
  const selected =
    picked !== undefined && facings.includes(picked)
      ? picked
      : (facings.find((facing) => tiles.get(facing)?.state === "rejected") ??
        "s");
  const tile = tiles.get(selected) ?? { state: "missing", facing: selected };

  const action = viewsAction(tiles, selected, count, jobIds);

  // Views on their way or in review would not match another camera.
  const settled = all.some(
    ({ state }) =>
      state === "approved" || state === "inReview" || state === "making"
  );
  const saved = views.plan ?? newPlan;
  const form = useForm({ defaultValues: planDraft(saved) });
  const edited = useSelector(form.store, ({ values }) => values);
  const draft = settled ? planDraft(saved) : edited;
  const select = (facing: Facing) => {
    setPicked(facing);
    if (!facings.includes(facing)) {
      setPickedCount(8);
    }
  };

  const { width, height } = character.targetSize;
  return (
    <div className="views-layout">
      <section className="views-main" aria-label="Views">
        <header>
          <div>
            <h2>Views</h2>
            <p>
              {cameraWords[draft.camera]} camera, {width} × {height},{" "}
              {colorWords(character)}
            </p>
          </div>
          <DirectionCountChoice count={count} onCount={setPickedCount} />
        </header>
        <ViewsGrid
          place={place}
          tiles={tiles}
          count={count}
          selected={selected}
          pixels={width}
          onSelect={select}
        />
        <Waiting
          tiles={all}
          jobIds={jobIds}
          jobsProblem={jobsProblem}
          onOpenReview={(jobId) => {
            onOpenReview(jobId);
          }}
        />
      </section>
      <Inspector
        place={place}
        character={character}
        tiles={tiles}
        tile={tile}
        jobsUnread={jobsProblem !== undefined}
        draft={draft}
        onDraft={
          settled
            ? undefined
            : ({ camera, equipment }) => {
                form.setFieldValue("camera", camera);
                form.setFieldValue("equipment", equipment);
              }
        }
        action={action}
        open={openFacings(tiles, count, action)}
        onFacing={select}
        onMake={onMake}
        onOpenReview={onOpenReview}
        onSetAside={onSetAside}
        complete={facings.every(
          (facing) => tiles.get(facing)?.state === "approved"
        )}
        onAnimations={onAnimations}
      />
    </div>
  );
}

/** The four or eight directions of one character, with what to do next. */
export function ViewsSection({
  core,
  projectId,
  assetId,
  active = true,
  ...openers
}: {
  core: ViewsCore;
  projectId: string;
  assetId: string;
  /** False while the section is mounted but hidden. */
  active?: boolean;
} & ViewsOpeners) {
  const place = { core, projectId };
  const views = useCharacterViews(place, assetId, active);
  return (
    <div className="views-section">
      {views.state === "ready" && (
        <ReadyViews key={assetId} place={place} views={views} {...openers} />
      )}
      {views.state === "loading" && (
        <output className="views-message">Loading views…</output>
      )}
      {views.state === "unsupported" && (
        <div className="views-message" role="alert">
          <h2>This image can’t have direction views</h2>
          <p>{views.message}</p>
        </div>
      )}
      {views.state === "error" && (
        <div className="views-message" role="alert">
          <h2>The views can’t be shown</h2>
          <p>{views.message}</p>
          <Button
            variant="secondary"
            size="compact"
            disabled={views.retrying}
            focusableWhenDisabled
            onClick={() => {
              views.retry();
            }}
          >
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
