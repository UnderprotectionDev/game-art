import type { GodotClipContent } from "@gameartcraft/contracts";
import { useMemo } from "react";

import { share } from "../../../animations/canvas/clip-painter";
import { onPicture } from "../../../animations/canvas/feet-view";
import { paintCell } from "../../../animations/canvas/sheet-painter";
import { sheetPictures } from "../../../animations/ui/sprite-sheet/sheet-env";
import { useClip, useSheetPicture } from "./clip-env";
import { clipOf } from "./clip-words";
import { useDelivery } from "./delivery-env";
import { CopyButton, LinkedWords, ToCheckTile } from "./delivery-evidence";
import type { Content, Delivery } from "./delivery-kind";
import { BreakableName, EvidenceTile, FileText } from "./delivery-parts";

const footTile = 96;

/** The first cell as it is in the PNG, with the line it stands on. */
function FirstCell({ clip, on }: { clip: GodotClipContent; on: string }) {
  const { cell, pivot, frames } = clip;
  const { data } = useSheetPicture(clip);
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
          aria-label={`F${frames[0]?.id} on ${on}`}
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

export function FootLineTile({ content }: { content: Content }) {
  const clip = clipOf(content);
  const { cell, pivot } = clip;
  return (
    <EvidenceTile title="Foot line" note={`pivot ${pivot.x}, ${pivot.y}`}>
      <div className="godot-foot">
        <FirstCell clip={clip} on="the foot line" />
        <p>
          Every cell is {cell.width} × {cell.height}, so the feet stay on one
          line. Trimmed edges are kept as cell margins.
        </p>
      </div>
    </EvidenceTile>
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
            text={`Give ${view.resource.name} to an AnimatedSprite2D, then play it from code. We cannot see whether you did.`}
          />
        </p>
        <div className="godot-copy-line">
          <code title={line}>
            <BreakableName name={line} />
          </code>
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

/** An effect has no feet; its cells share the point it plays around. */
export function PivotTile({ content }: { content: Content }) {
  const clip = clipOf(content);
  const { cell, pivot } = clip;
  return (
    <EvidenceTile title="Pivot" note={`${pivot.x}, ${pivot.y}`}>
      <div className="godot-foot">
        <FirstCell clip={clip} on="its pivot" />
        <p>
          Every cell is {cell.width} × {cell.height} around one point, so the
          effect stays in place. Trimmed edges are kept as cell margins.
        </p>
      </div>
    </EvidenceTile>
  );
}

/** How the files belong together and how to play them. */
function ClipUseTiles({ content }: { content: Content }) {
  const { view } = useDelivery();
  return (
    <>
      <EvidenceTile title="How the files depend">
        <LinkedWords
          words={[
            view.resource.name,
            "reads",
            view.pictures[0]?.name ?? "its picture",
          ]}
        />
      </EvidenceTile>
      <InYourSceneTile clip={clipOf(content)} />
    </>
  );
}

/** Beside a clip that is about to be written, or on its way. */
export function FirstClipEvidence({ content }: { content: Content }) {
  return (
    <>
      <FootLineTile content={content} />
      <ClipUseTiles content={content} />
    </>
  );
}

export function FirstEffectEvidence({ content }: { content: Content }) {
  return (
    <>
      <PivotTile content={content} />
      <ClipUseTiles content={content} />
    </>
  );
}

export function CheckClipTile({
  delivery: {
    content,
    pictures: [picture],
    resource,
    replaces,
  },
}: {
  delivery: Delivery;
}) {
  const { character, effect } = useClip();
  const clip = clipOf(content);
  const points = [
    ...(picture.before === "same" ? [] : ["Godot imported the new picture"]),
    ...(picture.before === "same" && resource.before !== "same"
      ? ["Godot read the new animation"]
      : []),
    // Scenes already showed this clip before.
    ...(replaces === null
      ? []
      : [
          effect
            ? "Your scenes still show the effect"
            : `Your scenes still show the ${character}`,
        ]),
    `${clip.animation} plays ${clip.frames.length} ${clip.frames.length === 1 ? "frame" : "frames"} in the game`,
  ];
  return (
    <>
      <ToCheckTile points={points} />
      <InYourSceneTile clip={clip} />
    </>
  );
}
