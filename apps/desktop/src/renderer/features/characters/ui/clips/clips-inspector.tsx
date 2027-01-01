import type { ViewPlan } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import { rejectedIn } from "../views/view-tiles";
import type { ViewTile } from "../views/view-tiles";
import {
  cameraWords,
  carriedLabel,
  facingWords,
  sideWord,
} from "../views/view-words";
import { tilePicture, ViewPicture } from "../views/views-picture";
import { Compared, OpensWith, Reason } from "../views/views-rejected";
import { ViewStatus } from "../views/views-status";
import type { ClipLaunch } from "./clip-launch";
import { clipId, clipStep } from "./clip-tiles";
import type { ClipTile, ClipTiles } from "./clip-tiles";
import type { ClipsActions } from "./clips-action";
import type { ClipReading, ClipsPlace } from "./clips-data";
import { ClipTilePicture, StepPicture } from "./clips-picture";
import type { ClipsPlayer } from "./clips-player";

const checkTitles: Record<ClipTile["state"], string> = {
  approved: "Same in every direction",
  inReview: "Check in Review",
  rejected: "Check when it comes back",
  failed: "Check when it comes back",
  making: "Check when it comes back",
  missing: "Check when it comes back",
};

function Checks({ title, plan }: { title: string; plan: ViewPlan }) {
  return (
    <section className="clips-checks" aria-label={title}>
      <h3>{title}</h3>
      <dl>
        <div>
          <dt>Camera</dt>
          <dd>{cameraWords[plan.camera]}</dd>
        </div>
        {plan.equipment.map((carried, index) => (
          <div key={index}>
            <dt>{carriedLabel(carried)}</dt>
            <dd>{sideWord(carried.side)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** What a new request of this direction really sends. */
function Opens({
  place,
  tile,
  tiles,
  view,
  pixels,
  action,
  steps,
}: {
  place: ClipsPlace;
  tile: ClipTile;
  tiles: ClipTiles;
  view: Extract<ViewTile, { state: "approved" }>;
  pixels: number;
  action: string;
  /** Whether a request can send a second picture. */
  steps: boolean;
}) {
  const { short } = facingWords[tile.facing];
  const step = clipStep(tiles, tile.facing);
  const source = tilePicture(view);
  return (
    <section className="views-opens" aria-label="Generate opens with">
      <h3>Generate opens with</h3>
      <OpensWith
        gives="look"
        title={`${short} view, approved`}
        detail="Gives the look and the angle"
      >
        {source && (
          <ViewPicture
            place={place}
            source={source}
            alt=""
            box={60}
            pixels={pixels}
          />
        )}
      </OpensWith>
      {step && steps && (
        <OpensWith
          gives="step"
          title={`${facingWords[step.facing].short} ${action}, frame ${step.frame}`}
          detail="Gives the step only"
        >
          <StepPicture place={place} step={step} box={64} />
        </OpensWith>
      )}
      {step && !steps && (
        <p>Codex takes 1 image this time, so no step goes with it.</p>
      )}
    </section>
  );
}

/** Why the last clip that came back was rejected. */
function LastRejection({ tile }: { tile: ClipTile }) {
  const rejected = rejectedIn(tile);
  if (rejected === undefined) {
    return null;
  }
  return (
    <>
      {tile.state === "approved" && (
        <p className="views-note">
          The redraw was set aside. The approved clip stays in use.
        </p>
      )}
      <Reason
        rejection={rejected.rejection}
        plan={rejected.plan}
        from="your reason in Review"
      />
    </>
  );
}

/** A rejected clip is drawn again instead. */
const hasColours = ({ state, approved }: ClipTile) =>
  state === "inReview" || approved !== undefined;

/** The shown direction: its clip beside its view, and the next step. */
export function ClipsInspector({
  place,
  action,
  plan,
  pixels,
  tile,
  tiles,
  view,
  reading,
  player,
  next: { action: next, alone },
  jobsUnread,
  steps,
  onMake,
  onOpenReview,
  onOpenViews,
  deliver,
  onMatchColours,
}: {
  place: ClipsPlace;
  action: string;
  plan: ViewPlan;
  /** The width of a view. */
  pixels: number;
  tile: ClipTile;
  tiles: ClipTiles;
  view: ViewTile | undefined;
  reading: ClipReading | undefined;
  player: ClipsPlayer;
  next: ClipsActions;
  /** Nothing new can be made while the jobs can't be read. */
  jobsUnread: boolean;
  steps: boolean;
  onMake: (launch: Pick<ClipLaunch, "facings" | "note">) => void;
  onOpenReview: (jobId: string, resultId: string) => void;
  onOpenViews: () => void;
  /** The next step once every shown direction is approved. */
  deliver?: { label: string; handleOpen: () => void };
  onMatchColours: () => void;
}) {
  const { facing, state } = tile;
  const { short, name } = facingWords[facing];
  const lowerAction = action.toLocaleLowerCase("en");
  const approvedView = view?.state === "approved" ? view : undefined;
  const viewSource = approvedView && tilePicture(approvedView);
  const clip = player.clips.get(facing);
  const compares = reading?.state !== "none" || viewSource !== undefined;
  const asksAgain =
    state === "rejected" || state === "failed" || state === "missing";
  return (
    <aside className="views-inspector" aria-label="Clip details">
      <div className="views-inspector-body">
        <header>
          <h2>
            {name} {lowerAction}
          </h2>
          <span>{clipId(tile)}</span>
        </header>
        {compares && (
          <ul className="views-comparison" aria-label="Compare">
            <Compared name={`${short} ${lowerAction}`} state={state}>
              <ClipTilePicture
                reading={reading}
                clip={clip}
                player={player}
                box={128}
                label={`${short} ${lowerAction}`}
                empty="No clip"
              />
            </Compared>
            <Compared
              name={`${short} view`}
              state={approvedView ? "approved" : "missing"}
            >
              {viewSource ? (
                <ViewPicture
                  place={place}
                  source={viewSource}
                  alt={`${short} view`}
                  box={128}
                  pixels={pixels}
                />
              ) : (
                <span className="views-tile-empty">No approved view</span>
              )}
            </Compared>
          </ul>
        )}
        {!compares && <ViewStatus state={state} />}
        <LastRejection tile={tile} />
        {asksAgain && approvedView && (
          <>
            <hr />
            <Opens
              place={place}
              tile={tile}
              tiles={tiles}
              view={approvedView}
              pixels={pixels}
              action={lowerAction}
              steps={steps}
            />
          </>
        )}
        <hr />
        <Checks title={checkTitles[state]} plan={plan} />
      </div>
      <footer data-next-step="">
        {deliver && (
          <Button onClick={deliver.handleOpen}>{deliver.label}</Button>
        )}
        {next.label !== undefined && (
          <Button
            disabled={jobsUnread && next.kind === "make"}
            onClick={() => {
              if (next.kind === "review") {
                onOpenReview(next.jobId, next.resultId);
              } else if (next.kind === "make") {
                onMake(next.launch);
              } else if (next.kind === "views") {
                onOpenViews();
              }
            }}
          >
            {next.label}
          </Button>
        )}
        {alone && (
          <Button
            variant="secondary"
            disabled={jobsUnread}
            onClick={() => {
              onMake(alone.launch);
            }}
          >
            {alone.label}
          </Button>
        )}
        {hasColours(tile) && (
          <Button variant="secondary" onClick={onMatchColours}>
            Match colors
          </Button>
        )}
        <p>{next.caption}</p>
      </footer>
    </aside>
  );
}
