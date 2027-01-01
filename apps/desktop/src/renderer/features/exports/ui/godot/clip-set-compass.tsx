import type { Facing } from "@gameartcraft/contracts";
import {
  RadioGroup,
  RadioGroupItem,
} from "@gameartcraft/ui/components/radio-group";
import type { ReactNode } from "react";

import {
  compassRows,
  facingWords,
} from "../../../characters/ui/views/view-words";
import { useFacingFocus } from "../../../characters/ui/views/views-keys";
import { useSheetPicture } from "./clip-env";
import type { ShownClip } from "./clip-env";
import { FileText } from "./delivery-parts";
import type { ResultKind } from "./delivery-parts";

export interface CompassCard {
  facing: Facing;
  /** "walk_nw" */
  name: string;
  /** The clip that is drawn. Undefined while there is none. */
  clip?: ShownClip;
  kind: ResultKind;
  /** "Changes" */
  word: string;
  /** The direction isn't approved, so it can't be picked. */
  missing?: boolean;
}

/** The first frame of a clip. */
function CardPicture({
  clip,
  css,
  ground,
}: {
  clip: ShownClip;
  css: number;
  ground: string;
}) {
  const { data, isError } = useSheetPicture(clip);
  const { cell, frames } = clip;
  return (
    <span
      className="godot-card-cell"
      data-ground={ground}
      style={{ width: cell.width * css, height: cell.height * css }}
    >
      {data && (
        <img
          alt=""
          draggable={false}
          src={data.picture}
          style={{ width: cell.width * css * frames.length }}
        />
      )}
      {isError && <small role="alert">Can’t be read</small>}
    </span>
  );
}

/** The directions where they point, around the file that holds them. */
export function Compass({
  cards,
  css,
  ground,
  centre: [file, note],
  footer,
  onCard,
  picked,
  cardLabel,
}: {
  cards: readonly CompassCard[];
  /** CSS px for one picture pixel. */
  css: number;
  ground: string;
  centre: readonly [file: string, note: string];
  footer?: ReactNode;
  onCard?: (facing: Facing) => void;
  /** Makes the cards toggles. */
  picked?: readonly Facing[];
  /** What a press does, for a screen reader. */
  cardLabel?: string;
}) {
  const { connect, move } = useFacingFocus(
    cards.filter(({ missing }) => missing !== true).map(({ facing }) => facing)
  );
  const card = (facing: Facing) => {
    const shown = cards.find((each) => each.facing === facing);
    if (shown === undefined) {
      return <i key={facing} />;
    }
    const { name, clip, kind, word, missing = false } = shown;
    const content = (
      <>
        <span className="godot-card-picture">
          {clip && <CardPicture {...{ clip, css, ground }} />}
        </span>
        <span className="godot-card-words">
          <b>{name}</b>
          <span>{word}</span>
        </span>
      </>
    );
    return onCard === undefined || missing ? (
      <div
        key={facing}
        className="godot-card"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- One card of the group around it.
        role="group"
        aria-label={`${facingWords[facing].name}, ${name}, ${word}`}
        data-kind={missing ? "missing" : kind}
      >
        {content}
      </div>
    ) : (
      <button
        key={facing}
        type="button"
        className="godot-card"
        aria-label={`${facingWords[facing].name}, ${name}, ${word}`}
        aria-pressed={picked?.includes(facing)}
        title={cardLabel}
        data-kind={kind}
        ref={(button) => {
          connect(facing, button);
        }}
        onKeyDown={(event) => {
          move(facing, event);
        }}
        onClick={() => {
          onCard(facing);
        }}
      >
        {content}
      </button>
    );
  };
  return (
    <div
      className="godot-compass"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A fieldset can't be laid out as a grid.
      role="group"
      aria-label="Directions"
    >
      <div>
        {compassRows.flatMap((row) =>
          row.map((facing) =>
            facing === null ? (
              <p key="centre">
                <b title={file}>
                  <FileText text={file} />
                </b>
                <span>{note}</span>
              </p>
            ) : (
              card(facing)
            )
          )
        )}
      </div>
      {footer !== undefined && <footer>{footer}</footer>}
    </div>
  );
}

/** Changes the direction that is on screen, not the ones that are delivered. */
export function DirectionChoice({
  clips,
  shown,
  onShow,
}: {
  clips: readonly { facing: Facing; animation: string }[];
  shown: Facing;
  onShow: (facing: Facing) => void;
}) {
  if (clips.length < 2) {
    return null;
  }
  return (
    <RadioGroup
      className="godot-direction-choice"
      aria-label="Direction on screen"
      value={shown}
      onValueChange={(next) => {
        const clip = clips.find(({ facing }) => facing === next);
        if (clip !== undefined) {
          onShow(clip.facing);
        }
      }}
    >
      {clips.map(({ facing, animation }) => (
        <label key={facing} title={animation}>
          <RadioGroupItem value={facing} aria-label={animation} />
          {facingWords[facing].short}
        </label>
      ))}
    </RadioGroup>
  );
}
