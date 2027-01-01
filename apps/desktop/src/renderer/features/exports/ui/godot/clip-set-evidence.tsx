import type { Facing } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import { joinLabels } from "../../../animations/store/join-labels";
import { FirstClipEvidence, FootLineTile } from "./clip-evidence";
import { useClipSet } from "./clip-set-env";
import { hasPath } from "./clip-set-views";
import {
  actionCount,
  actionWord,
  animationNames,
  clipSetOf,
  clipSource,
  expectedDirections,
  firstShown,
  isDeleted,
  liftOf,
  newerRevision,
  renewed,
  rhythmText,
  shared,
} from "./clip-set-words";
import { useDelivery } from "./delivery-env";
import { CopyButton, ToCheckTile } from "./delivery-evidence";
import type { ClipSetContent, Content, Delivery } from "./delivery-kind";
import {
  BreakableName,
  EvidenceTile,
  FactRows,
  RailNote,
} from "./delivery-parts";
import { count } from "./delivery-words";
import { posesText } from "./jump-path";

/** The approved clips a delivery is made of. */
function SourceTile({ set }: { set: ClipSetContent }) {
  const { view } = useClipSet();
  const clips = renewed(set);
  const first = view.disk.kind === "new";
  const expected = first ? expectedDirections(view) : [];
  const missing = expected.filter(({ after }) => after === null);
  return (
    <EvidenceTile
      title="Source clips"
      note={
        missing.length > 0 || first
          ? `${expected.length - missing.length} of ${expected.length} approved`
          : undefined
      }
    >
      <ul className="godot-sources">
        {clips.map((clip) => (
          <li key={clip.facing}>
            <b>{clip.animation}</b> <span>{clipSource(clip)}</span>
          </li>
        ))}
        {missing.map(({ facing, animation }) => (
          <li key={facing} data-missing>
            <b>{animation}</b> <span>Not approved</span>
          </li>
        ))}
      </ul>
    </EvidenceTile>
  );
}

const manyWords = [
  "",
  "",
  "both",
  "all three",
  "all four",
  "all five",
  "all six",
  "all seven",
  "all eight",
];

function SharedTile({ set }: { set: ClipSetContent }) {
  const clips = renewed(set);
  const { cell, pivot } = set;
  const alike =
    shared(clips, ({ frames }) => frames.length) !== undefined &&
    shared(clips, ({ lengthMs }) => lengthMs) !== undefined;
  return (
    <EvidenceTile
      title={
        alike && clips.length > 1
          ? `Same in ${manyWords[clips.length]}`
          : "Size and timing"
      }
    >
      <FactRows
        rows={[
          {
            label: "Cell",
            value: `${cell.width} × ${cell.height} · feet at ${pivot.y}`,
          },
          { label: "Frames", value: rhythmText(clips) },
        ]}
      />
    </EvidenceTile>
  );
}

function InYourGameTile({ set }: { set: ClipSetContent }) {
  const { view } = useDelivery();
  const clips = renewed(set);
  const clip = clips.find(({ facing }) => facing === "nw") ?? firstShown(clips);
  const line = `$AnimatedSprite2D.play("${clip.animation}")`;
  const soft =
    clips.some(({ hardEdges }) => hardEdges) && !view.target.nearestFilter;
  return (
    <EvidenceTile title="In your game" note="you do this in Godot">
      <div className="godot-scene-steps godot-game-steps">
        <p>
          {`Your code picks a ${actionWord(set.action, 1)} by name. Keep these names when you copy the line.`}
        </p>
        <div className="godot-copy-line">
          <code title={line}>
            <BreakableName name={line} />
          </code>
          <CopyButton small text={line} label="Copy" />
        </div>
        {soft && (
          <p>
            Set the node’s Texture Filter to Nearest, so its pixels stay sharp.
          </p>
        )}
      </div>
    </EvidenceTile>
  );
}

/** Beside clips that are about to be written, or on their way. */
export function FirstSetEvidence({ content }: { content: Content }) {
  const { view } = useClipSet();
  const set = clipSetOf(content);
  const clips = renewed(set);
  const clip = firstShown(clips);
  if (clips.length === 1 && view.disk.kind !== "new") {
    return <FirstClipEvidence content={clip} />;
  }
  if (!clips.some(hasPath)) {
    return (
      <>
        <SourceTile set={set} />
        <SharedTile set={set} />
        <InYourGameTile set={set} />
      </>
    );
  }
  const lift = Math.max(...clips.map(liftOf));
  return (
    <>
      <EvidenceTile
        title="Cells and poses"
        note={`${set.cell.width} × ${set.cell.height}`}
      >
        <p>{posesText(clip)}</p>
      </EvidenceTile>
      {lift > 0 && (
        <>
          <EvidenceTile title="Root offset is kept">
            <p>
              The lift is stored in the cell, so the {set.character} rises{" "}
              {clips.some((other) => liftOf(other) !== lift) && "up to "}
              {lift} px in cell{" "}
              {clip.frames.findIndex(
                ({ rootOffset }) => rootOffset === liftOf(clip)
              ) + 1}{" "}
              even if the game does not move it.
            </p>
          </EvidenceTile>
          <EvidenceTile title="Check in your game" note="we cannot see it">
            <p data-tone="warning">
              If your code also moves the player up during the{" "}
              {actionWord(set.action, 1)}, the two lifts add up.
            </p>
          </EvidenceTile>
        </>
      )}
      {lift === 0 && <InYourGameTile set={set} />}
    </>
  );
}

/** Says which directions the first delivery goes without. */
export function MissingNote() {
  const { view } = useClipSet();
  const missing = expectedDirections(view).filter(
    ({ after }) => after === null
  );
  if (missing.length === 0) {
    return null;
  }
  const names = animationNames(missing);
  const one = missing.length === 1;
  return (
    <RailNote
      tone="warning"
      title={`${missing.length > 3 ? actionCount(view.action, missing.length) : names} ${one ? "is" : "are"} not approved`}
    >
      {`${one ? "It is" : "They are"} left out. You can deliver ${one ? "it" : "them"} later, and the names in the game stay the same.`}
    </RailNote>
  );
}

export function CheckSetTile({ delivery }: { delivery: Delivery }) {
  const set = clipSetOf(delivery.content);
  const { pictures, resource, replaces } = delivery;
  const clips = renewed(set);
  const written = pictures.filter(({ before }) => before !== "same");
  const frames = shared(clips, (clip) => clip.frames.length);
  const [clip] = clips;
  const plays =
    clips.length === 1
      ? `${clip.animation} plays ${count(clip.frames.length, "frame")} in the game`
      : `${clips.length > 2 ? `All ${actionCount(set.action, clips.length)}` : animationNames(clips)} play${frames === undefined ? "" : ` ${count(frames, "frame")}`} in the game`;
  return (
    <>
      <ToCheckTile
        points={[
          ...(written.length === 0
            ? []
            : [
                `Godot imported the new ${written.length === 1 ? "picture" : "pictures"}`,
              ]),
          ...(written.length === 0 && resource.before !== "same"
            ? ["Godot read the new animation"]
            : []),
          ...(replaces === null
            ? []
            : [`Your scenes still show the ${set.character}`]),
          plays,
        ]}
      />
      <InYourGameTile set={set} />
    </>
  );
}

export function CheckedSetTile({ content }: { content: Content }) {
  return <FootLineTile content={firstShown(renewed(clipSetOf(content)))} />;
}

/** Directions that were deleted in Godot, and the way to get them back. */
export function DeletedNote({ picked }: { picked: readonly Facing[] }) {
  const { view, pick } = useClipSet();
  const deleted = view.directions.filter(isDeleted);
  if (deleted.length === 0) {
    return null;
  }
  const approved = deleted.filter(({ change }) => change.kind !== "missing");
  const one = deleted.length === 1;
  return (
    <>
      <RailNote
        title={`${animationNames(deleted)} ${one ? "is" : "are"} gone from the file`}
        tone="info"
      >
        {`Deleted in Godot, so ${one ? "it stays" : "they stay"} deleted unless you pick ${one ? "it" : "them"}.`}
      </RailNote>
      {approved.length > 0 && (
        <Button
          variant="secondary"
          size="compact"
          onClick={() => {
            pick([...picked, ...approved.map(({ facing }) => facing)]);
          }}
        >
          Bring {animationNames(approved)} back
        </Button>
      )}
    </>
  );
}

/** Approvals that Godot doesn't have yet, beside a finished delivery. */
function NewerNote() {
  const { view, pick } = useClipSet();
  const newer = view.directions.filter((plan) => newerRevision(plan) !== null);
  if (newer.length === 0) {
    return null;
  }
  const names = joinLabels(newer.map(({ animation }) => animation));
  return (
    <>
      <RailNote
        tone="info"
        title={`${names} ${newer.length === 1 ? "has" : "have"} a newer approval`}
      >
        {`Godot still has the ${newer.length === 1 ? "one" : "ones"} from an earlier delivery.`}
      </RailNote>
      <Button
        variant="secondary"
        size="compact"
        onClick={() => {
          pick(newer.map(({ facing }) => facing));
        }}
      >
        Deliver {newer.length === 1 ? names : count(newer.length, "direction")}
      </Button>
    </>
  );
}

const nonePicked: readonly Facing[] = [];

/** What a finished delivery left out of Godot. */
export function ReceiptNotes() {
  return (
    <>
      <DeletedNote picked={nonePicked} />
      <NewerNote />
    </>
  );
}
