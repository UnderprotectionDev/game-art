import { Switch } from "@gameartcraft/ui/components/switch";
import { useCallback, useId, useState } from "react";

import { wholeWidth } from "../tile-layout";
import { idleStatus } from "../tileset-models";
import type {
  ActionStatus,
  ApprovedTextureModel,
  Picture,
  SeamCount,
  TextureCandidate,
  TextureReviewModel,
  TextureReviewView,
  UnreadCandidate,
} from "../tileset-models";
import { counted, sizeText, undoLabels } from "../tileset-text";
import { CandidateStrip, openCard } from "./candidate-strip";
import type { CandidateCard } from "./candidate-strip";
import {
  ReviewHeader,
  reviewModes,
  StageSegments,
  TilesetsButton,
} from "./controls";
import {
  Inspector,
  InspectorFooter,
  InspectorSection,
  remakeButton,
  stepButton,
} from "./inspector-parts";
import type { FooterAction } from "./inspector-parts";
import { PictureView, repeated } from "./tile-art";
import type { StyleVars } from "./tile-art";
import { UnreadInspector, UnreadStage } from "./unread-candidate";

export type TextureAction = "approve" | "edit" | "undo" | "remake";
type Layout = TextureReviewView["layout"];

/** Fill needs many copies, and still 1:1 up to this size. */
const fillLimit = (width: number) => Math.min(128, Math.max(64, width));

/** How wide one tile is drawn in each layout. */
const shownWidth = (layout: Layout, width: number) =>
  wholeWidth(width, { one: 384, three: 128, fill: fillLimit(width) }[layout]);

/** Compare draws each layout one step smaller. */
const comparedWidth = (layout: Layout, width: number) =>
  wholeWidth(width, { one: 128, three: 64, fill: fillLimit(width) }[layout]);

function zoomText(shown: number, width: number) {
  if (shown === width) {
    return "1:1";
  }
  return shown > width ? `${shown / width}×` : `1/${width / shown}×`;
}

/** A smaller picture mixes its pixels; dropping some could hide a seam. */
const smoothBelow = (shown: number, { width }: Picture) =>
  shown < width ? "tilesets-smooth" : undefined;

const layouts = [
  ["one", "1 tile"],
  ["three", "3 × 3"],
  ["fill", "Fill"],
] as const satisfies readonly (readonly [Layout, string])[];

const clean = ({ prepared }: SeamCount) => prepared === 0;
type Seams = TextureCandidate["seams"];
const seamList = (seams: Seams) =>
  seams.topToBottom === undefined
    ? [seams.leftToRight]
    : [seams.leftToRight, seams.topToBottom];
const repeatsCleanly = (seams: Seams) => seamList(seams).every(clean);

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
      <PictureView
        className={smoothBelow(width, picture)}
        picture={repeated(picture, width)}
        repeat
      />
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
      <PictureView
        className={smoothBelow(width, picture)}
        picture={repeated(picture, width)}
        repeat
      />
      {outline && <span aria-hidden="true" />}
    </div>
  );
}

function TextureLayout({
  candidate,
  model,
  view,
  width,
}: {
  candidate: TextureCandidate;
  model: TextureReviewModel;
  view: TextureReviewView;
  width: number;
}) {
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
  const good = repeatsCleanly(candidate.seams);
  const sourceHasJumps = seamList(candidate.seams).some(
    ({ source }) => source > 0
  );
  let sourceCaption = "As it was generated";
  if (!one) {
    sourceCaption = sourceHasJumps
      ? "Edge pixels jump where copies meet"
      : "Copies meet without edge jumps";
  }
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
        <p data-tone={!one && sourceHasJumps ? "danger" : undefined}>
          {sourceCaption}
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

/** One texture on its own, without the picture it was cut from. */
export function TextureStage({
  model,
  view,
  onView,
}: {
  model: ApprovedTextureModel;
  view: TextureReviewView;
  onView: (view: TextureReviewView) => void;
}) {
  const width = shownWidth(view.layout, model.size.width);
  const sideways = model.repeats === "sideways";
  const one = view.layout === "one";
  return (
    <div className="tilesets-stage" data-kind="texture">
      <StageHeader
        view={view}
        zoom={zoomText(width, model.size.width)}
        onView={onView}
      />
      {view.layout === "fill" ? (
        <FillLayout
          picture={model.picture}
          width={width}
          sideways={sideways}
          outline={view.outline}
        />
      ) : (
        <div className="tilesets-panes">
          <section aria-label="Texture">
            <Copies
              picture={model.picture}
              width={width}
              copies={
                one
                  ? { columns: 1, rows: 1 }
                  : { columns: 3, rows: sideways ? 1 : 3 }
              }
              outline={view.outline && !one}
            />
          </section>
        </div>
      )}
    </div>
  );
}

const countTone = (count: number) => (count === 0 ? "success" : "danger");

export function SeamTable({ seams, edge }: { seams: Seams; edge: number }) {
  const rows = [
    { label: "Left to right", count: seams.leftToRight },
    ...(seams.topToBottom === undefined
      ? []
      : [{ label: "Top to bottom", count: seams.topToBottom }]),
  ];
  const title = repeatsCleanly(seams)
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

function repetitionText(layout: Layout) {
  return layout === "fill"
    ? "Look for a detail that comes back in every copy. If one stands out, pick a calmer candidate."
    : "A clean seam can still look like wallpaper. Switch to Fill and look for a detail that comes back in every copy.";
}

function PreparedPreviews({ picture }: { picture: Picture }) {
  const sizes = new Set([
    wholeWidth(picture.width, Math.min(256, picture.width)),
    wholeWidth(picture.width, 128),
  ]);
  return (
    <div className="tilesets-previews">
      {[...sizes].map((size) => (
        <figure key={size}>
          <PictureView
            className={smoothBelow(size, picture)}
            picture={repeated(picture, size)}
            width={size}
            height={(size * picture.height) / picture.width}
          />
          <figcaption>{zoomText(size, picture.width)}</figcaption>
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
  const { made } = candidate;
  const leftover = seamList(candidate.seams).reduce(
    (total, { prepared }) => total + prepared,
    0
  );
  const step = (action: TextureAction, label: string) =>
    stepButton(status, onAction, action, label);
  const good = leftover === 0;
  const approve = step(
    "approve",
    good
      ? `Approve prepared ${candidate.label}`
      : `Approve ${candidate.label} as it is`
  );
  const undo = made && step("undo", undoLabels[made.step]);
  let repair: FooterAction | undefined;
  if (!good) {
    // The Editor only erases, and a hole on an edge shows as a line too.
    repair =
      undo ??
      (model.replacement === undefined
        ? remakeButton(status, onAction)
        : undefined);
  }
  const replaces =
    model.replacement === undefined
      ? ""
      : `Replaces ${model.replacement.current} as ${model.replacement.next}. `;
  return (
    <Inspector
      title={`${candidate.slot} · ${candidate.label} · Seams`}
      note={size}
    >
      <div className="tilesets-inspector-body">
        <SeamTable seams={candidate.seams} edge={model.size.height} />
        <InspectorSection
          title="Repetition is yours to judge"
          className="tilesets-repetition"
        >
          <p>{repetitionText(view.layout)}</p>
        </InspectorSection>
        <section className="tilesets-prepared" aria-label="Prepared tile">
          <header>
            <h3>Prepared · {size}</h3>
            <span data-tone="success">up to date</span>
          </header>
          <PreparedPreviews picture={candidate.prepared} />
        </section>
        {made && undo && good && (
          <InspectorSection
            title="Changed on this device"
            className="tilesets-made"
          >
            <p>Started from {made.from}, which stays as it was.</p>
            <TilesetsButton
              size="small"
              pending={undo.pending}
              disabledReason={undo.disabledReason}
              onClick={undo.handleClick}
            >
              {undo.label}
            </TilesetsButton>
          </InspectorSection>
        )}
      </div>
      <InspectorFooter
        primary={repair ?? approve}
        secondary={good ? step("edit", "Open in Editor") : repair && approve}
        error={status.error}
        note={`${replaces}Saves exactly the ${size} prepared PNG above${good ? "" : `, with the ${counted(leftover, "pixel")} that still ${leftover === 1 ? "jumps" : "jump"}`}. The source PNG stays untouched.`}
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
  onProgress,
}: {
  model: TextureReviewModel;
  view: TextureReviewView;
  status?: ActionStatus<TextureAction>;
  onView: (view: TextureReviewView) => void;
  onSelect: (id: string) => void;
  onAction: (
    action: TextureAction,
    candidate: TextureCandidate | UnreadCandidate
  ) => void;
  onProgress?: () => void;
}) {
  // Keep both 3 × 3 previews in view. The repeated bitmap and the zoom
  // label need the same integer scale, which CSS alone cannot supply.
  const [compact, setCompact] = useState(false);
  const measure = useCallback((node: HTMLElement | null) => {
    let observer: ResizeObserver | undefined;
    if (node && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(([entry]) => {
        const { width } = entry.contentRect;
        setCompact(width >= 408 && width < 784);
      });
      observer.observe(node);
    }
    return () => {
      observer?.disconnect();
    };
  }, []);
  const present = model.slots.filter((slot) => "id" in slot);
  const candidates = present.filter((slot) => slot.state === "ready");
  const candidate =
    present.find(({ id }) => id === model.selectedId) ?? present[0];
  if (candidate === undefined) {
    return null;
  }
  const compare = view.mode === "compare" && candidates.length > 0;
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
  const pair =
    compact &&
    !compare &&
    view.layout === "three" &&
    comparedWidth(view.layout, width) <= 64;
  const shown = (compare || pair ? comparedWidth : shownWidth)(
    view.layout,
    width
  );
  const zoom = zoomText(shown, width);
  return (
    <div className="tilesets-review-screen">
      <section
        ref={measure}
        className="tilesets-review"
        aria-label={`Review ${model.name}`}
      >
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
        {!compare && candidate.state !== "ready" ? (
          <UnreadStage candidate={candidate} kind="texture" />
        ) : (
          <div
            className="tilesets-stage"
            data-kind="texture"
            data-pair={pair || undefined}
          >
            <StageHeader view={view} zoom={zoom} onView={onView} />
            {candidate.state === "ready" && !compare ? (
              <TextureLayout
                candidate={candidate}
                model={model}
                view={view}
                width={shown}
              />
            ) : (
              <CompareTextures
                model={{ ...model, selectedId: candidate.id }}
                candidates={candidates}
                view={view}
                onSelect={onSelect}
              />
            )}
          </div>
        )}
        <CandidateStrip
          kind="texture"
          cards={cards}
          hint="Select one to inspect or approve"
          selectedId={candidate.id}
          onSelect={onSelect}
          onProgress={onProgress}
        />
      </section>
      {candidate.state === "ready" ? (
        <SeamInspector
          candidate={candidate}
          model={model}
          view={view}
          status={status}
          onAction={(action) => {
            onAction(action, candidate);
          }}
        />
      ) : (
        <UnreadInspector
          candidate={candidate}
          kind="Texture"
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
