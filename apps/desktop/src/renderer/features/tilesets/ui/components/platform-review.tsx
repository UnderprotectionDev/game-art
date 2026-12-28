import {
  brokenPlace,
  brokenPlaces,
  placesOf,
  wholeWidth,
} from "../tile-layout";
import { buildTiles, idleStatus } from "../tileset-models";
import type {
  ActionStatus,
  GroundPicture,
  GroundTab,
  JoinBreak,
  PlatformCandidate,
  PlatformReviewModel,
  PlatformReviewView,
  SetCheck,
  ShownGround,
  TileLayout,
  UnreadCandidate,
} from "../tileset-models";
import { counted, tilesText } from "../tileset-text";
import { joinGround } from "../tileset-tiles";
import { CandidateStrip, openCard } from "./candidate-strip";
import type { CandidateCard } from "./candidate-strip";
import { ReviewHeader, reviewModes, StageSegments } from "./controls";
import type { Tone } from "./controls";
import { nextSelection, SampleGround, TileDock } from "./ground-stage";
import type { GroundMarks } from "./ground-stage";
import { filledText, SetInspector, setCheckStatus } from "./set-inspector";
import type { SetAction } from "./set-inspector";
import { GroundView, PictureView, TileView } from "./tile-art";
import { UnreadInspector, UnreadStage } from "./unread-candidate";

const extraTabs = [
  ["before", "Before"],
  ["after", "After"],
  ["split", "Split"],
  ["tiles", "Tiles"],
] as const;

export const groundTabs = [
  ["sample", "Sample ground"],
  ["shuffled", "Shuffled"],
] as const satisfies readonly (readonly [GroundTab, string])[];

/** How much of the set the shown ground uses. */
export function groundCoverage(layout: TileLayout, tiles: number) {
  const shown = new Set(placesOf(layout).map(({ tile }) => tile)).size;
  return shown >= tiles
    ? `All ${tiles} tiles are on this ground`
    : `${shown} of ${tiles} tiles are on this ground`;
}

const placeCount = (layout: TileLayout, wanted: readonly number[]) =>
  placesOf(layout).filter(({ tile }) => wanted.includes(tile)).length;

function groundStatus(
  check: SetCheck,
  layout: TileLayout,
  tiles: number
): { text: string; tone: Tone } {
  if (check.state === "missing") {
    const missing = check.missing.map(({ tile }) => tile);
    return {
      text: `${counted(missing.length, "tile")} missing, needed in ${counted(placeCount(layout, missing), "place")}`,
      tone: "danger",
    };
  }
  if (check.state === "filled") {
    const filled = check.tiles.map(({ tile }) => tile);
    return {
      text:
        filled.length === 0
          ? filledText(check)
          : `${filledText(check)} in ${counted(placeCount(layout, filled), "place")}`,
      tone: "success",
    };
  }
  if (check.state === "breaks") {
    if (check.breaks.length === 0) {
      return {
        text: `Art touches an open side of ${tilesText(check.blockedSides ?? [])}`,
        tone: "warning",
      };
    }
    const { length } = brokenPlaces(layout, check.breaks);
    return {
      text:
        length === 0
          ? "The joins that break are not on this ground"
          : `A line shows in ${counted(length, "place")}`,
      tone: "warning",
    };
  }
  return { text: groundCoverage(layout, tiles), tone: "text" };
}

/** What to point at on a ground. */
export function marksOf(check: SetCheck): GroundMarks {
  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- Every other check has nothing to mark.
  switch (check.state) {
    case "missing": {
      return {
        missing: check.missing.map(({ tile }) => tile),
        blocked: check.blockedSides,
      };
    }
    case "filled": {
      return {
        filled: [...check.tiles, ...(check.thin ?? [])].map(({ tile }) => tile),
      };
    }
    case "breaks": {
      return { breaks: check.breaks, blocked: check.blockedSides };
    }
    default: {
      return {};
    }
  }
}

const setOf = ({ tiles }: PlatformReviewModel) =>
  tiles.length > buildTiles.hills ? buildTiles.thin : buildTiles.hills;

/** The place of a broken join: on the shown ground, on the other one, or on a
 * small ground of its own when neither has it. */
function showBreak(
  model: PlatformReviewModel,
  view: PlatformReviewView,
  join: JoinBreak
): PlatformReviewView {
  const other = view.ground === "sample" ? "shuffled" : "sample";
  for (const ground of [view.ground, other] as const) {
    const place = brokenPlace(model[ground], join);
    if (place !== undefined) {
      return {
        ...view,
        ground,
        join: undefined,
        selection: { tile: join.tile, place },
      };
    }
  }
  return {
    ...view,
    // Every candidate has its own broken joins, so nothing is compared here.
    mode: "single",
    join,
    selection: {
      tile: join.tile,
      place: brokenPlace(joinGround(join, setOf(model)), join) ?? 0,
    },
  };
}

/** The join the ground is drawn around, while this candidate breaks it. */
function shownJoin(
  { mode, join }: PlatformReviewView,
  candidate: PlatformCandidate | UnreadCandidate
) {
  return mode === "single" &&
    join !== undefined &&
    candidate.state === "ready" &&
    candidate.check.state === "breaks" &&
    candidate.check.breaks.some(
      ({ tile, neighbour, side }) =>
        tile === join.tile && neighbour === join.neighbour && side === join.side
    )
    ? join
    : undefined;
}

const joinTab = ({ tile, neighbour }: JoinBreak) =>
  [
    "join",
    tile === neighbour
      ? `Around tile ${tile}`
      : `Around tiles ${tile} and ${neighbour}`,
  ] as const;

/** Tiles of a drawn repetition ground are at most this wide. */
const repetitionCell = 64;

function Repetition({ picture }: { picture: GroundPicture }) {
  return "src" in picture ? (
    <PictureView picture={picture} />
  ) : (
    <GroundView
      {...picture}
      cell={wholeWidth(picture.atlas.tile.width, repetitionCell)}
    />
  );
}

function ExtraTilesStage({
  check,
  view,
}: {
  check: Extract<SetCheck, { state: "extended" }>;
  view: PlatformReviewView["extra"];
}) {
  const extra = check.top + check.solid;
  const panes = [
    {
      id: "before",
      title: "Before",
      note: `the same ${check.strips.length} tiles`,
      picture: check.before,
    },
    {
      id: "after",
      title: "After",
      note: `${check.strips.length + extra} tiles, picked at random`,
      picture: check.after,
    },
  ].filter(({ id }) => view === "split" || view === id);
  return (
    <div className="tilesets-extra">
      <div className="tilesets-extra-panes">
        {panes.map(({ id, title, note, picture }) => (
          <figure key={id}>
            <Repetition picture={picture} />
            <figcaption>
              <strong>{title}</strong> {note}
            </figcaption>
          </figure>
        ))}
      </div>
      <dl>
        {check.strips.map(({ label, tiles }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {tiles.map((tile) => (
                <TileView
                  key={tile}
                  atlas={check.atlas}
                  tile={tile}
                  size={48}
                />
              ))}
              <span className="sr-only">
                1 tile and {tiles.length - 1} extra
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function GroundHeader({
  view,
  join,
  text,
  tone,
  onView,
}: {
  view: PlatformReviewView;
  /** The ground of this join is shown. */
  join?: JoinBreak;
  text: string;
  tone?: Tone;
  onView: (view: PlatformReviewView) => void;
}) {
  return (
    <header>
      <StageSegments
        label="Ground"
        value={join === undefined ? view.ground : "join"}
        options={
          join === undefined ? groundTabs : [...groundTabs, joinTab(join)]
        }
        onChange={(ground: ShownGround) => {
          if (ground === "join") {
            return;
          }
          onView({
            ...view,
            ground,
            join: undefined,
            selection: { ...view.selection, place: 0 },
          });
        }}
      />
      <p data-tone={tone}>{text}</p>
    </header>
  );
}

function SingleStage({
  model,
  candidate,
  layout,
  join,
  view,
  onView,
}: {
  model: PlatformReviewModel;
  candidate: PlatformCandidate;
  layout: TileLayout;
  join?: JoinBreak;
  view: PlatformReviewView;
  onView: (view: PlatformReviewView) => void;
}) {
  const { check, atlas } = candidate;
  if (check.state === "extended" && view.extra !== "tiles") {
    return (
      <div className="tilesets-stage">
        <header>
          <StageSegments
            label="Extra tiles view"
            value={view.extra}
            options={extraTabs}
            onChange={(extra) => {
              onView({ ...view, extra });
            }}
          />
          <p>Same edges, different middle</p>
        </header>
        <ExtraTilesStage check={check} view={view.extra} />
      </div>
    );
  }
  const status = groundStatus(check, layout, model.tiles.length);
  const marks = marksOf(check);
  const tiles = [...model.tiles, ...(candidate.extraTiles ?? [])];
  return (
    <div className="tilesets-stage">
      {check.state === "extended" ? (
        <header>
          <StageSegments
            label="Extra tiles view"
            value={view.extra}
            options={extraTabs}
            onChange={(extra) => {
              onView({ ...view, extra });
            }}
          />
          <p>{counted(tiles.length, "tile")}</p>
        </header>
      ) : (
        <GroundHeader
          view={view}
          join={join}
          onView={onView}
          text={status.text}
          tone={status.tone}
        />
      )}
      <div className="tilesets-stage-ground">
        {check.state !== "extended" && (
          <SampleGround
            atlas={atlas}
            tiles={tiles}
            layout={layout}
            marks={marks}
            selection={view.selection}
            onSelect={(selection) => {
              onView({ ...view, selection });
            }}
          />
        )}
        <TileDock
          atlas={atlas}
          tiles={tiles}
          marks={marks}
          selection={view.selection}
          onSelect={(tile) => {
            onView({
              ...view,
              selection: nextSelection(layout, view.selection, tile),
            });
          }}
        />
      </div>
    </div>
  );
}

/** Every ready candidate on the same ground, with the same tile marked. */
function CompareStage({
  model,
  candidates,
  layout,
  view,
  onView,
  onSelect,
}: {
  model: PlatformReviewModel;
  candidates: readonly PlatformCandidate[];
  layout: TileLayout;
  view: PlatformReviewView;
  onView: (view: PlatformReviewView) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="tilesets-stage">
      <GroundHeader
        view={view}
        onView={onView}
        text="The same ground for every candidate"
      />
      <ul className="tilesets-compare" aria-label="Compare candidates">
        {candidates.map(({ id, slot, label, atlas, check }) => {
          const status = setCheckStatus(check);
          return (
            <li key={id}>
              <button
                type="button"
                aria-pressed={id === model.selectedId}
                onClick={() => {
                  onSelect(id);
                }}
              >
                <span>
                  <span>
                    <b>{slot}</b> {label}
                  </span>{" "}
                  <span data-tone={status.tone}>{status.text}</span>
                </span>
                <SampleGround
                  atlas={atlas}
                  tiles={model.tiles}
                  layout={layout}
                  marks={marksOf(check)}
                  selection={view.selection}
                  scale={0.5}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function PlatformReview({
  model,
  view,
  status = idleStatus,
  onView,
  onSelect,
  onAction,
  onProgress,
}: {
  model: PlatformReviewModel;
  view: PlatformReviewView;
  status?: ActionStatus<SetAction>;
  onView: (view: PlatformReviewView) => void;
  /** Another candidate was picked. */
  onSelect: (id: string) => void;
  onAction: (
    action: SetAction,
    candidate: PlatformCandidate | UnreadCandidate
  ) => void;
  onProgress?: () => void;
}) {
  const present = model.slots.filter((slot) => "id" in slot);
  const candidates = present.filter((slot) => slot.state === "ready");
  const candidate =
    present.find(({ id }) => id === model.selectedId) ?? present[0];
  if (candidate === undefined) {
    return null;
  }
  const join = shownJoin(view, candidate);
  const layout =
    join === undefined ? model[view.ground] : joinGround(join, setOf(model));
  const compare = view.mode === "compare" && candidates.length > 0;
  let stage = (
    <CompareStage
      model={{ ...model, selectedId: candidate.id }}
      candidates={candidates}
      layout={layout}
      view={view}
      onView={onView}
      onSelect={onSelect}
    />
  );
  if (!compare) {
    stage =
      candidate.state === "ready" ? (
        <SingleStage
          model={model}
          candidate={candidate}
          layout={layout}
          join={join}
          view={view}
          onView={onView}
        />
      ) : (
        <UnreadStage candidate={candidate} kind="platform" />
      );
  }
  const cards = model.slots.map((slot): CandidateCard =>
    slot.state === "ready"
      ? {
          slot: slot.slot,
          id: slot.id,
          label: slot.label,
          status: setCheckStatus(slot.check),
          picture: (
            <TileView atlas={slot.atlas} tile={slot.cover} size={44.8} />
          ),
        }
      : openCard(slot)
  );
  return (
    <div className="tilesets-review-screen">
      <section className="tilesets-review" aria-label={`Review ${model.name}`}>
        <ReviewHeader
          trail={`Tilesets › ${model.name} · ${present.length} of ${model.slots.length} candidates ready`}
          title={
            compare ? `Compare ${model.name}` : `Review ${candidate.label}`
          }
        >
          <StageSegments
            label="Review mode"
            tone="nav"
            value={view.mode}
            options={reviewModes}
            onChange={(mode) => {
              onView({ ...view, mode });
            }}
          />
        </ReviewHeader>
        {stage}
        <CandidateStrip
          kind="platform"
          cards={cards}
          hint="Incomplete sets can't be approved"
          selectedId={candidate.id}
          onSelect={onSelect}
          onProgress={onProgress}
        />
      </section>
      {candidate.state === "ready" ? (
        <SetInspector
          candidate={candidate}
          replacement={model.replacement}
          tiles={model.tiles}
          layout={layout}
          selection={view.selection}
          inspectExtras={view.extra === "tiles"}
          status={status}
          onTile={(tile) => {
            onView({ ...view, selection: { tile, place: 0 } });
          }}
          onBreak={(broken) => {
            onView(showBreak(model, view, broken));
          }}
          onAction={(action) => {
            onAction(action, candidate);
          }}
        />
      ) : (
        <UnreadInspector
          candidate={candidate}
          kind="Platform"
          status={status}
          onRemake={
            model.replacement === undefined
              ? () => {
                  onAction("remake", candidate);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
