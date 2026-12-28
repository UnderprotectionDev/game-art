import { Switch } from "@gameartcraft/ui/components/switch";
import { useId } from "react";

import { idleStatus } from "../tileset-models";
import type {
  ActionStatus,
  Picture,
  SeamCount,
  TextureCandidate,
  TextureReviewModel,
  TextureReviewView,
} from "../tileset-models";
import { sizeText } from "../tileset-text";
import { CandidateStrip, openCard } from "./candidate-strip";
import type { CandidateCard } from "./candidate-strip";
import { ReviewHeader, reviewModes, StageSegments } from "./controls";
import {
  Inspector,
  InspectorFooter,
  InspectorSection,
} from "./inspector-parts";
import { PictureView, repeated } from "./tile-art";
import type { StyleVars } from "./tile-art";

export type TextureAction = "approve" | "edit";
type Layout = TextureReviewView["layout"];

/** How wide one tile is drawn in each layout, in whole steps. */
function shownWidth(layout: Layout, width: number) {
  const fit = { one: 384, three: 128, fill: 64 }[layout];
  return width * Math.max(1, Math.floor(fit / width));
}

/** Compare draws each layout one step smaller. */
const comparedWidth = (layout: Layout, width: number) =>
  shownWidth(layout === "one" ? "three" : "fill", width);

function zoomText(shown: number, width: number) {
  return shown === width ? "1:1" : `${shown / width}×`;
}

const layouts = [
  ["one", "1 tile"],
  ["three", "3 × 3"],
  ["fill", "Fill"],
] as const satisfies readonly (readonly [Layout, string])[];

const clean = ({ prepared }: SeamCount) => prepared === 0;
const seamList = ({ seams }: TextureCandidate) =>
  seams.topToBottom === undefined
    ? [seams.leftToRight]
    : [seams.leftToRight, seams.topToBottom];
const repeatsCleanly = (candidate: TextureCandidate) =>
  seamList(candidate).every(clean);

/** Copies of one picture with the outline around a single tile. */
function Copies({
  picture,
  width,
  copies,
  outline,
}: {
  picture: Picture;
  width: number;
  copies: { columns: number; rows: number };
  outline: boolean;
}) {
  const height = (width * picture.height) / picture.width;
  const style: StyleVars = {
    width: width * copies.columns,
    height: height * copies.rows,
    "--tile-width": `${width}px`,
    "--tile-height": `${height}px`,
  };
  return (
    <div className="tilesets-copies" style={style}>
      <PictureView picture={repeated(picture, width)} repeat />
      {outline && (
        <span
          aria-hidden="true"
          data-column={copies.columns > 1 ? 1 : 0}
          data-row={copies.rows > 1 ? 1 : 0}
        />
      )}
    </div>
  );
}

function FillLayout({
  picture,
  width,
  sideways,
  outline,
}: {
  picture: Picture;
  width: number;
  sideways: boolean;
  outline: boolean;
}) {
  const style: StyleVars = {
    "--tile-width": `${width}px`,
    "--tile-height": `${(width * picture.height) / picture.width}px`,
  };
  return (
    <div
      className="tilesets-fill"
      data-sideways={sideways || undefined}
      style={style}
    >
      <PictureView picture={repeated(picture, width)} repeat />
      {outline && <span aria-hidden="true" />}
    </div>
  );
}

function TextureLayout({
  candidate,
  model,
  view,
}: {
  candidate: TextureCandidate;
  model: TextureReviewModel;
  view: TextureReviewView;
}) {
  const width = shownWidth(view.layout, model.size.width);
  const sideways = model.repeats === "sideways";
  if (view.layout === "fill") {
    return (
      <FillLayout
        picture={candidate.prepared}
        width={width}
        sideways={sideways}
        outline={view.outline}
      />
    );
  }
  const one = view.layout === "one";
  const copies = one
    ? { columns: 1, rows: 1 }
    : { columns: 3, rows: sideways ? 1 : 3 };
  const good = repeatsCleanly(candidate);
  let verdict = "Copies meet without a line";
  if (one) {
    verdict = "The tile you approve";
  } else if (!good) {
    verdict = "A line still shows where copies meet";
  }
  return (
    <div className="tilesets-panes">
      <section aria-label="Source">
        <h3>Source</h3>
        <Copies
          picture={candidate.source}
          width={width}
          copies={copies}
          outline={view.outline && !one}
        />
        <p data-tone={one ? undefined : "danger"}>
          {one
            ? "As it was generated"
            : "A line shows wherever two copies meet"}
        </p>
      </section>
      <section aria-label="Prepared">
        <h3>Prepared</h3>
        <Copies
          picture={candidate.prepared}
          width={width}
          copies={copies}
          outline={view.outline && !one}
        />
        <p data-tone={good ? "success" : "danger"}>{verdict}</p>
      </section>
    </div>
  );
}

function CompareTextures({
  model,
  candidates,
  view,
  onSelect,
}: {
  model: TextureReviewModel;
  candidates: readonly TextureCandidate[];
  view: TextureReviewView;
  onSelect: (id: string) => void;
}) {
  const width = comparedWidth(view.layout, model.size.width);
  const sideways = model.repeats === "sideways";
  return (
    <ul className="tilesets-compare" aria-label="Compare candidates">
      {candidates.map(({ id, slot, label, prepared }) => (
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
              </span>
            </span>
            {view.layout === "fill" ? (
              <FillLayout
                picture={prepared}
                width={width}
                sideways={sideways}
                outline={view.outline}
              />
            ) : (
              <Copies
                picture={prepared}
                width={width}
                copies={
                  view.layout === "one"
                    ? { columns: 1, rows: 1 }
                    : { columns: 3, rows: sideways ? 1 : 3 }
                }
                outline={view.outline && view.layout === "three"}
              />
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

function StageHeader({
  view,
  zoom,
  onView,
}: {
  view: TextureReviewView;
  zoom: string;
  onView: (view: TextureReviewView) => void;
}) {
  const id = useId();
  return (
    <header>
      <StageSegments
        label="Tile layout"
        value={view.layout}
        options={layouts}
        onChange={(layout) => {
          onView({ ...view, layout });
        }}
      />
      <div>
        <span>{zoom}</span>
        {view.layout !== "one" && (
          <>
            <i aria-hidden="true" />
            <Switch
              id={id}
              className="tilesets-outline-switch"
              checked={view.outline}
              onCheckedChange={(outline) => {
                onView({ ...view, outline });
              }}
            />
            <label htmlFor={id}>Outline one tile</label>
          </>
        )}
      </div>
    </header>
  );
}

const countTone = (count: number) => (count === 0 ? "success" : "danger");

function SeamTable({
  candidate,
  edge,
}: {
  candidate: TextureCandidate;
  edge: number;
}) {
  const { seams } = candidate;
  const rows = [
    { label: "Left to right", count: seams.leftToRight },
    ...(seams.topToBottom === undefined
      ? []
      : [{ label: "Top to bottom", count: seams.topToBottom }]),
  ];
  const title = repeatsCleanly(candidate)
    ? "The prepared tile repeats cleanly"
    : "The prepared tile still shows a line";
  return (
    <InspectorSection title={title} className="tilesets-seams">
      <p>Edge pixels that jump between copies, of {edge}.</p>
      <table>
        <thead>
          <tr>
            <th scope="col">Edge</th>
            <th scope="col">Source</th>
            <th scope="col">Prepared</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, count }) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td data-tone={countTone(count.source)}>{count.source}</td>
              <td data-tone={countTone(count.prepared)}>{count.prepared}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </InspectorSection>
  );
}

function repetitionText(layout: Layout, landmark: string | undefined) {
  if (layout === "fill") {
    return landmark === undefined
      ? "Look for a detail that comes back in every copy. If one stands out, pick a calmer candidate or paint it out in the Editor."
      : `The seams are clean, but ${landmark} come back in every copy. Pick a calmer candidate, or paint ${landmark} out in the Editor.`;
  }
  return landmark === undefined
    ? "A clean seam can still look like wallpaper. Switch to Fill and look for a detail that comes back in every copy."
    : `A clean seam can still look like wallpaper. Switch to Fill and watch ${landmark}: they come back in every copy.`;
}

function PreparedPreviews({ picture }: { picture: Picture }) {
  const steps = [...new Set([1, Math.max(1, Math.floor(128 / picture.width))])];
  return (
    <div className="tilesets-previews">
      {steps.map((step) => (
        <figure key={step}>
          <PictureView
            picture={{ ...picture, scale: step }}
            width={picture.width * step}
            height={picture.height * step}
          />
          <figcaption>{step === 1 ? "1:1" : `${step}×`}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function SeamInspector({
  candidate,
  model,
  view,
  status,
  onAction,
}: {
  candidate: TextureCandidate;
  model: TextureReviewModel;
  view: TextureReviewView;
  status: ActionStatus<TextureAction>;
  onAction: (action: TextureAction) => void;
}) {
  const size = sizeText(model.size);
  const waitingFor = (action: TextureAction) =>
    status.pending === undefined || status.pending === action
      ? undefined
      : "Wait for the current step to finish.";
  const outOfDate = candidate.current
    ? undefined
    : "This tile no longer matches its source. Prepare it again before you approve it.";
  return (
    <Inspector
      title={`${candidate.slot} · ${candidate.label} · Seams`}
      note={size}
    >
      <div className="tilesets-inspector-body">
        <SeamTable candidate={candidate} edge={model.size.height} />
        <InspectorSection
          title="Repetition is yours to judge"
          className="tilesets-repetition"
        >
          <p>{repetitionText(view.layout, candidate.landmark)}</p>
        </InspectorSection>
        <section className="tilesets-prepared" aria-label="Prepared tile">
          <header>
            <h3>Prepared · {size}</h3>
            <span data-tone={candidate.current ? "success" : "warning"}>
              {candidate.current ? "up to date" : "out of date"}
            </span>
          </header>
          <PreparedPreviews picture={candidate.prepared} />
        </section>
      </div>
      <InspectorFooter
        primary={{
          label: `Approve prepared ${candidate.label}`,
          pending: status.pending === "approve",
          disabledReason: outOfDate ?? waitingFor("approve"),
          handleClick: () => {
            onAction("approve");
          },
        }}
        secondary={{
          label: "Open in Editor",
          pending: status.pending === "edit",
          disabledReason: waitingFor("edit"),
          handleClick: () => {
            onAction("edit");
          },
        }}
        error={status.error}
        note={
          outOfDate ??
          `Saves exactly the ${size} prepared PNG above. The source PNG stays untouched.`
        }
      />
    </Inspector>
  );
}

export function TextureReview({
  model,
  view,
  status = idleStatus,
  onView,
  onSelect,
  onAction,
}: {
  model: TextureReviewModel;
  view: TextureReviewView;
  status?: ActionStatus<TextureAction>;
  onView: (view: TextureReviewView) => void;
  onSelect: (id: string) => void;
  onAction: (action: TextureAction, candidate: TextureCandidate) => void;
}) {
  const candidates = model.slots.filter((slot) => slot.state === "ready");
  const candidate =
    candidates.find(({ id }) => id === model.selectedId) ?? candidates[0];
  if (candidate === undefined) {
    return null;
  }
  const compare = view.mode === "compare";
  const cards = model.slots.map((slot): CandidateCard =>
    slot.state === "ready"
      ? {
          slot: slot.slot,
          id: slot.id,
          label: slot.label,
          status: { text: "Ready to review", tone: "review" },
          picture: (
            <PictureView
              picture={repeated(slot.prepared, 40)}
              width={40}
              height={40}
            />
          ),
        }
      : openCard(slot)
  );
  const { width } = model.size;
  const zoom = zoomText(
    (compare ? comparedWidth : shownWidth)(view.layout, width),
    width
  );
  return (
    <div className="tilesets-review-screen">
      <section className="tilesets-review" aria-label={`Review ${model.name}`}>
        <ReviewHeader
          trail={`Tilesets › ${model.name} · ${candidates.length} of ${model.slots.length} candidates ready`}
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
        <div className="tilesets-stage" data-kind="texture">
          <StageHeader view={view} zoom={zoom} onView={onView} />
          {compare ? (
            <CompareTextures
              model={{ ...model, selectedId: candidate.id }}
              candidates={candidates}
              view={view}
              onSelect={onSelect}
            />
          ) : (
            <TextureLayout candidate={candidate} model={model} view={view} />
          )}
        </div>
        <CandidateStrip
          kind="texture"
          cards={cards}
          hint="Select one to inspect or approve"
          selectedId={candidate.id}
          onSelect={onSelect}
        />
      </section>
      <SeamInspector
        candidate={candidate}
        model={model}
        view={view}
        status={status}
        onAction={(action) => {
          onAction(action, candidate);
        }}
      />
    </div>
  );
}
