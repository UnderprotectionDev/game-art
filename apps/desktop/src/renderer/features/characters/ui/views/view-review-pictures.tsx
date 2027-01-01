import type {
  CharacterView,
  CharacterViews,
  Facing,
  ViewChecks,
} from "@gameartcraft/contracts";
import { skipToken, useQuery } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import { shortCandidateId } from "../../../jobs/ui/job-view-model";
import { viewErrorCode, viewPreviewReads } from "./view-review-model";
import type { Compared, Neighbour } from "./view-review-model";
import { facingsOf, facingWords } from "./view-words";
import type { DirectionCount } from "./view-words";

export interface PictureSource {
  jobs: Pick<CoreQueryUtils["jobs"], "referencePreview">;
  characters: Pick<CoreQueryUtils["characters"], "viewPreview">;
  projectId: string;
}

/** An approved Revision as it was saved. */
export function useApprovedPicture(
  { jobs, projectId }: Pick<PictureSource, "jobs" | "projectId">,
  revisionId: string | undefined
) {
  return useQuery(
    jobs.referencePreview.queryOptions({
      input: revisionId === undefined ? skipToken : { projectId, revisionId },
      networkMode: "always",
      retry: false,
      staleTime: Number.POSITIVE_INFINITY,
    })
  );
}

function useViewPicture(
  source: PictureSource,
  view: CharacterView | undefined
) {
  const { characters, projectId } = source;
  const approved = useApprovedPicture(
    source,
    view?.state === "approved" ? view.revision.revisionId : undefined
  );
  const prepared = useQuery(
    characters.viewPreview.queryOptions({
      ...viewPreviewReads,
      input:
        view?.state === "inReview"
          ? { projectId, resultId: view.resultId }
          : skipToken,
    })
  );
  return view?.state === "approved"
    ? { png: approved.data, error: approved.error }
    : { png: prepared.data?.png, error: prepared.error };
}

/** Says why no picture is on show: a figure that is cut off or split is saved,
 * but it cannot become a view. */
export function pictureWords(error: Error | null) {
  if (error === null) {
    return "Loading…";
  }
  return viewErrorCode(error) === "VIEW_FRAME_INVALID"
    ? "Can’t be used as a view"
    : "Picture not readable";
}

export function ViewPicture({
  source,
  view,
}: {
  source: PictureSource;
  view: CharacterView;
}) {
  const { png, error } = useViewPicture(source, view);
  if (png === undefined) {
    return <p>{pictureWords(error)}</p>;
  }
  return <img src={png} alt={`${facingWords[view.facing].name} view`} />;
}

export function ApprovedMark({ size = 13 }: { size?: number }) {
  return (
    <span className="view-review-mark" data-tone="success">
      <CheckIcon size={size} strokeWidth={2.8} aria-hidden="true" /> Approved
    </span>
  );
}

function ReviewMark({ children }: { children: ReactNode }) {
  return (
    <span className="view-review-mark" data-tone="review">
      <i aria-hidden="true" /> {children}
    </span>
  );
}

/** What stands beside the new picture. An empty place says so. */
export function NeighbourCard<T extends Compared>({
  place: { facing, item },
  label,
  children,
}: {
  place: Neighbour<T>;
  label: (item: T) => string;
  children: (item: T) => ReactNode;
}) {
  const shown = item === undefined || item.state === "rejected" ? null : item;
  return (
    <li className="view-review-card" data-empty={shown === null}>
      <header>
        <b>{facingWords[facing].short}</b>
        {shown?.state === "approved" && <ApprovedMark />}
        {shown?.state === "inReview" && <ReviewMark>To review</ReviewMark>}
      </header>
      {shown === null ? (
        <p>
          {facingWords[facing].name}{" "}
          {item === undefined ? "is not made yet." : "was set aside."}
        </p>
      ) : (
        <>
          {children(shown)}
          <footer>{label(shown)}</footer>
        </>
      )}
    </li>
  );
}

export type ReviewState = "new" | "approved" | "rejected";

export interface NewView {
  facing: Facing;
  label: string;
  state: ReviewState;
  /** The picture, or why there is none. */
  picture: ReactNode;
}

export function NewCard({ fresh }: { fresh: NewView }) {
  return (
    <li className="view-review-card" data-new>
      <header>
        <b>{facingWords[fresh.facing].short}</b>
        {fresh.state === "new" && <ReviewMark>New</ReviewMark>}
        {fresh.state === "approved" && <ApprovedMark />}
        {fresh.state === "rejected" && (
          <span className="view-review-mark" data-tone="danger">
            Set aside
          </span>
        )}
      </header>
      {fresh.picture}
      <footer>{fresh.label}</footer>
    </li>
  );
}

const viewLabel = (view: CharacterView) =>
  view.state === "approved"
    ? `${shortId("A", view.revision.assetId)}/R${view.revisionNumber}`
    : shortCandidateId(view);

/** The new view between its neighbours. */
export function ReviewStrip({
  source,
  fresh,
  before,
  after,
}: {
  source: PictureSource;
  fresh: NewView;
  before: Neighbour;
  after: Neighbour;
}) {
  const picture = (view: CharacterView) => (
    <ViewPicture source={source} view={view} />
  );
  return (
    <ol className="view-review-strip" aria-label="New view and its neighbours">
      <NeighbourCard place={before} label={viewLabel}>
        {picture}
      </NeighbourCard>
      <NewCard fresh={fresh} />
      <NeighbourCard place={after} label={viewLabel}>
        {picture}
      </NeighbourCard>
    </ol>
  );
}

function shiftWords(shift: number) {
  if (shift === 0) {
    return "not moved";
  }
  return `moved ${Math.abs(shift)} px ${shift > 0 ? "down" : "up"}`;
}

/** What the core measured on this computer. */
export function LocalChecks({
  artHeight,
  referenceArtHeight,
  checks,
  palette,
}: {
  artHeight: number;
  referenceArtHeight: number;
  checks: ViewChecks;
  palette: { name: string } | null | undefined;
}) {
  const { size, colors, recoloredPixels, groundRow, groundShift } = checks;
  const colorCount = `${colors} ${colors === 1 ? "color" : "colors"}`;
  const facts = [
    {
      label: "Size",
      value: `${size.width} × ${size.height} px`,
      note: `Art height ${artHeight} px · reference ${referenceArtHeight} px`,
    },
    {
      label: "Colors",
      value: `${colorCount} from ${palette?.name ?? "the character"}`,
      note:
        recoloredPixels === 0
          ? "none changed"
          : `${recoloredPixels} px changed`,
    },
    {
      label: "Feet",
      value: `Row ${groundRow}`,
      note: shiftWords(groundShift),
    },
  ];
  return (
    <dl className="view-review-checks" aria-label="Local checks">
      {facts.map(({ label, value, note }) => (
        <div key={label}>
          <CheckIcon size={15} strokeWidth={2.8} aria-hidden="true" />
          <dt>{label}</dt>
          <dd>
            {value}
            {note !== undefined && <span>{note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Every direction at one size, standing on the same row. */
export function GroundRow({
  source,
  views,
  count,
  fresh,
}: {
  source: PictureSource;
  views: CharacterViews;
  count: DirectionCount;
  fresh: NewView;
}) {
  const ground = ((views.groundRow + 1) / views.targetSize.height) * 100;
  return (
    <section className="view-review-row" aria-label="All directions">
      <header>
        <strong>
          <i aria-hidden="true" /> {facingWords[fresh.facing].short}
          {fresh.state === "new" && ", new"}
        </strong>
        <span>{fresh.label}</span>
        <p>Feet row {views.groundRow}</p>
      </header>
      <ol>
        {facingsOf(count).map((facing) => {
          const view = views.views.find((item) => item.facing === facing);
          const current = facing === fresh.facing;
          const shown =
            view?.state === "approved" || view?.state === "inReview"
              ? view
              : undefined;
          return (
            <li
              key={facing}
              data-new={current || undefined}
              data-empty={!current && shown === undefined}
              title={facingWords[facing].name}
            >
              <b>{facingWords[facing].short}</b>
              {(current || shown !== undefined) && (
                <div>
                  {current
                    ? fresh.picture
                    : shown && <ViewPicture source={source} view={shown} />}
                  <i aria-hidden="true" style={{ top: `${ground}%` }} />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
