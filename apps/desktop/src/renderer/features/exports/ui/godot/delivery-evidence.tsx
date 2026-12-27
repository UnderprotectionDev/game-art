import type {
  GodotClipContent,
  GodotClipDelivery,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { useMemo } from "react";

import { share } from "../../../animations/canvas/clip-painter";
import { onPicture } from "../../../animations/canvas/feet-view";
import { paintCell } from "../../../animations/canvas/sheet-painter";
import { sheetPictures } from "../../../animations/ui/sprite-sheet/sheet-env";
import { useDelivery, useSheetPicture } from "./delivery-env";
import { DashedBox, EvidenceTile, FileText } from "./delivery-parts";
import type { StripsTab } from "./delivery-viewer";
import { hiddenText, lengthMs } from "./delivery-words";

const footTile = 96;

/** The first cell as it is in the PNG, with the line its feet stand on. */
function FootCell({ clip }: { clip: GodotClipContent }) {
  const { cell, pivot, frames, revision } = clip;
  const { data } = useSheetPicture(revision.revisionId);
  const pictures = useMemo(() => data && sheetPictures(data), [data]);
  const scale = Math.min(footTile / cell.width, footTile / cell.height);
  const inside =
    pivot.x >= 0 &&
    pivot.x <= cell.width &&
    pivot.y >= 0 &&
    pivot.y <= cell.height;
  return (
    <div
      className="godot-foot-cell"
      style={{ width: cell.width * scale, height: cell.height * scale }}
    >
      {pictures && (
        <canvas
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- One cell of the PNG is drawn on this canvas.
          role="img"
          aria-label={`F${frames[0]?.id} on the foot line`}
          {...cell}
          ref={(canvas) =>
            canvas === null
              ? undefined
              : onPicture(pictures, { picture: "sheet" }, (image) => {
                  paintCell(canvas, image, { count: frames.length, cell }, 0);
                })
          }
        />
      )}
      {inside && (
        <>
          <span style={{ top: share(pivot.y, cell.height) }} />
          <i
            style={{
              left: share(pivot.x, cell.width),
              top: share(pivot.y, cell.height),
            }}
          />
        </>
      )}
    </div>
  );
}

export function FootLineTile({ clip }: { clip: GodotClipContent }) {
  const { cell, pivot } = clip;
  return (
    <EvidenceTile title="Foot line" note={`pivot ${pivot.x}, ${pivot.y}`}>
      <div className="godot-foot">
        <FootCell clip={clip} />
        <p>
          Every cell is {cell.width} × {cell.height}, so the feet stay on one
          line. Trimmed edges are kept as cell margins.
        </p>
      </div>
    </EvidenceTile>
  );
}

/** Three words in a row, such as "a.tres reads a.png". */
export function LinkedWords({
  words: [from, link, to],
}: {
  words: readonly [string, string, string];
}) {
  return (
    <div className="godot-linked">
      <b title={from}>{from}</b> <span>{link}</span> <b title={to}>{to}</b>
    </div>
  );
}

export function CopyButton({
  text,
  label,
  small = false,
}: {
  text: string;
  label: string;
  small?: boolean;
}) {
  const copy = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      await navigator.clipboard.writeText(text);
    },
  });
  let shown = label;
  if (copy.isSuccess) {
    shown = "Copied";
  } else if (copy.isError) {
    shown = "Couldn’t copy";
  }
  return (
    <Button
      variant="secondary"
      size={small ? "sm" : "default"}
      aria-live="polite"
      onClick={() => {
        copy.mutate();
      }}
    >
      {shown}
    </Button>
  );
}

function InYourSceneTile({ clip }: { clip: GodotClipContent }) {
  const { view } = useDelivery();
  const line = `$AnimatedSprite2D.play("${clip.animation}")`;
  return (
    <EvidenceTile title="In your scene" note="you do this in Godot">
      <div className="godot-scene-steps">
        <p>
          <FileText
            text={`Give ${view.animation.name} to an AnimatedSprite2D, then play it from code. We cannot see whether you did.`}
          />
        </p>
        <div className="godot-copy-line">
          <code title={line}>{line}</code>
          <CopyButton small text={line} label="Copy" />
        </div>
        {clip.hardEdges && !view.target.nearestFilter && (
          <p>
            Set the node’s Texture Filter to Nearest, so its pixels stay sharp.
          </p>
        )}
      </div>
    </EvidenceTile>
  );
}

/** Beside a clip that is about to be written, or on its way. */
export function FirstEvidence({ clip }: { clip: GodotClipContent }) {
  const { view } = useDelivery();
  return (
    <>
      <FootLineTile clip={clip} />
      <EvidenceTile title="How the files depend">
        <LinkedWords
          words={[view.animation.name, "reads", view.picture.name]}
        />
      </EvidenceTile>
      <InYourSceneTile clip={clip} />
    </>
  );
}

export function framesTab(clip: GodotClipContent): StripsTab {
  const { frames, plays, animation } = clip;
  const hidden = hiddenText(clip);
  const order =
    frames.length === 1 ? "1 frame" : `${frames.length} frames in this order`;
  return {
    name: "Frames",
    layout: "single",
    strips: [
      {
        label: animation,
        note: `${order} · ${lengthMs(frames)} ms · ${plays === "loop" ? "loops" : "plays once"}`,
        clip,
      },
    ],
    children: () =>
      hidden !== null && <p className="godot-strip-note">{hidden}</p>,
  };
}

/** Choices or files, each with what it means. */
export function MeaningTile({
  title,
  note,
  rows,
}: {
  title: string;
  note?: string;
  rows: readonly (readonly [name: string, text: string])[];
}) {
  return (
    <EvidenceTile title={title} note={note}>
      <dl className="godot-meanings">
        {rows.map(([name, text]) => (
          <div key={name}>
            <dt>
              <FileText text={name} />
            </dt>
            <dd>
              <FileText text={text} />
            </dd>
          </div>
        ))}
      </dl>
    </EvidenceTile>
  );
}

export function CheckInGodotTile({
  delivery: { clip, picture, animation, replaces },
}: {
  delivery: GodotClipDelivery;
}) {
  const { place } = useDelivery();
  const points = [
    ...(picture.before === "same" ? [] : ["Godot imported the new picture"]),
    ...(picture.before === "same" && animation.before !== "same"
      ? ["Godot read the new animation"]
      : []),
    // Scenes already showed this clip before.
    ...(replaces === null
      ? []
      : [`Your scenes still show the ${place.names.character}`]),
    `${clip.animation} plays ${clip.frames.length} ${clip.frames.length === 1 ? "frame" : "frames"} in the game`,
  ];
  return (
    <EvidenceTile title="Check in Godot" note="we cannot see this">
      <DashedBox>
        <ul className="godot-to-check">
          {points.map((point) => (
            <li key={point}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18" />
              </svg>
              {point}
            </li>
          ))}
        </ul>
      </DashedBox>
      <p>Godot reads the changed files when you switch to its window.</p>
    </EvidenceTile>
  );
}
