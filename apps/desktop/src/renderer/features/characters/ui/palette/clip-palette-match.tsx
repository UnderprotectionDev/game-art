import type { ClipMatch } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { ChevronLeftIcon, LockIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { ReactNode, RefObject } from "react";

import { pictureImage } from "../../../animations/canvas/clip-painter";
import { ClipCanvas } from "../../../animations/ui/clip-editor/clip-stage";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import {
  fitSourceScale,
  usePreviewBox,
} from "../../../image-viewer/ui/preview-scale";
import { ClipPicture } from "../character-picture";
import { useClipPlayer } from "../stage/use-clip-player";
import { facingWords } from "../views/view-words";
import { MatchSide } from "./match-side";
import { materialName, matchTitle, nowWords, sourceTitle } from "./match-words";
import { matchErrorMessage, useClipMatch } from "./use-clip-match";
import type { ClipMatchWork, MatchPlace } from "./use-clip-match";

import "./clip-palette-match.css";

function sourceLabel({ source, track }: ClipMatch) {
  if (source.kind === "candidate") {
    return shortId("C", source.resultId);
  }
  const number = track.revision?.number;
  const asset = shortId("A", source.assetId);
  return number === undefined ? asset : `${asset}/R${number}`;
}

function Side({
  title,
  note,
  attach,
  children,
}: {
  title: "Now" | "After";
  note: string;
  attach?: ReturnType<typeof usePreviewBox>["attach"];
  children: ReactNode;
}) {
  return (
    <figure data-side={title}>
      <div className="character-well" ref={attach}>
        {children}
      </div>
      <figcaption>
        <b>{title}</b>
        <span>{note}</span>
      </figcaption>
    </figure>
  );
}

function afterMessage(
  { references, groups }: ClipMatch,
  { chosen }: ClipMatchWork,
  action: string
) {
  if (references.length === 0) {
    return `Approve this ${action.toLowerCase()} in another direction first. Its colors are used here.`;
  }
  if (groups.length === 0) {
    return "Nothing to change. The approved directions have all of these colors.";
  }
  return chosen.length === 0 ? "Pick a color to match." : undefined;
}

function Comparison({
  match,
  work,
  place: { action, facing },
  surface,
}: {
  match: ClipMatch;
  work: ClipMatchWork;
  place: MatchPlace;
  surface: RefObject<HTMLElement | null>;
}) {
  const { track, pictures } = match;
  const { chosen } = work;
  const { attach, box, dpr } = usePreviewBox();
  const { frame, place, bar } = useClipPlayer(track, surface);
  const { now, after } = useMemo(
    () => ({
      now: Object.fromEntries(
        pictures.map(({ name, now: url }) => [name, url])
      ),
      after: Object.fromEntries(
        pictures.map(({ name, after: url }) => [name, url])
      ),
    }),
    [pictures]
  );
  // Decoded ahead, so the first round doesn't blink.
  useEffect(() => {
    for (const { picture } of track.frames) {
      pictureImage(now, picture);
      pictureImage(after, picture);
    }
  }, [track.frames, now, after]);

  const message = afterMessage(match, work, action);
  const targets = [...new Set(chosen.map(({ to }) => to))];
  const named = nowWords(chosen);
  const like = nowWords(targets.map((family) => ({ family, name: undefined })));
  const sprite = (shown: typeof now, side: string) => (
    <ClipCanvas
      layers={frame === undefined ? [] : [{ frame }]}
      canvas={track.canvas}
      pictures={shown}
      scale={fitSourceScale(box, track.canvas, dpr)}
      label={`${side}, ${facingWords[facing].name} ${action.toLowerCase()}, frame ${place}`}
    />
  );
  return (
    <>
      <div className="clip-match-pair" aria-busy={work.preview.isFetching}>
        <Side title="Now" note={named} attach={attach}>
          {sprite(now, "Now")}
        </Side>
        <Side
          title="After"
          note={message === undefined ? `${like}, like the others` : ""}
        >
          {message === undefined ? sprite(after, "After") : <p>{message}</p>}
        </Side>
      </div>
      {bar}
    </>
  );
}

function Sources({ match, action }: { match: ClipMatch; action: string }) {
  const { references } = match;
  return (
    <section className="clip-match-sources" aria-label="Approved directions">
      <header>
        <h3>{sourceTitle(references.length, action)}</h3>
        {references.length > 0 && (
          <span>
            <LockIcon aria-hidden="true" />
            They stay exactly as they are
          </span>
        )}
      </header>
      {references.length > 0 && (
        <ul>
          {references.map(({ assetId, facing }) => (
            <li key={facing} className="character-well">
              <ClipPicture clip={{ assetId }} size={96} />
              <abbr title={facingWords[facing].name}>
                {facingWords[facing].short}
              </abbr>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Waiting({ work: { preview } }: { work: ClipMatchWork }) {
  return (
    <div className="clip-match-waiting character-well">
      {preview.isError ? (
        <>
          <p role="alert">
            {matchErrorMessage(
              preview.error,
              "The colors can’t be compared right now. Nothing changed."
            )}
          </p>
          <Button
            variant="secondary"
            size="compact"
            disabled={preview.isFetching}
            focusableWhenDisabled
            onClick={() => {
              void preview.refetch();
            }}
          >
            Retry
          </Button>
        </>
      ) : (
        <output>Comparing the colors…</output>
      )}
    </div>
  );
}

/** Gives one direction's clip the colors of the approved directions and saves
 * it as another clip to review. */
export function ClipPaletteMatch({
  onBack,
  onReview,
  ...place
}: MatchPlace & {
  onBack: () => void;
  onReview: (jobId: string, resultId: string) => void;
}) {
  const { characterAssetId, action, facing } = place;
  const work = useClipMatch({ characterAssetId, action, facing }, onReview);
  const { chosen, preview } = work;
  // A failed read must not leave an old picture that looks current.
  const match = preview.isError ? undefined : work.match;
  const surface = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  const clip = `${facingWords[facing].name} ${action.toLowerCase()}`;
  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape leaves this page before the card hears it.
    <div
      className="clip-match"
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !event.defaultPrevented &&
          !(event.target instanceof HTMLInputElement)
        ) {
          event.preventDefault();
          onBack();
        }
      }}
    >
      <section
        className="clip-match-main"
        aria-label="Match colors"
        ref={surface}
      >
        <header>
          <div>
            <Button
              variant="secondary"
              size="compact"
              className="mb-2"
              onClick={onBack}
            >
              <ChevronLeftIcon aria-hidden="true" />
              Back to {action.toLowerCase()}
            </Button>
            <small>
              {match === undefined ? clip : `${sourceLabel(match)} · ${clip}`}
            </small>
            <h2 tabIndex={-1} ref={heading}>
              {matchTitle(
                chosen.map(({ family, name }) => materialName(family, name))
              )}
            </h2>
          </div>
          <span>
            <LockIcon aria-hidden="true" />
            Runs on this device. Nothing is sent.
          </span>
        </header>
        {match === undefined ? (
          <Waiting work={work} />
        ) : (
          <>
            <Comparison
              match={match}
              work={work}
              place={place}
              surface={surface}
            />
            <Sources match={match} action={action} />
          </>
        )}
      </section>
      <MatchSide work={{ ...work, match }} />
    </div>
  );
}
