import type { ClipAsset } from "@gameartcraft/contracts";
import { useState } from "react";
import type { CSSProperties } from "react";

import { drawnBox } from "../../animations/canvas/drawn-rows";
import type { DrawnBox } from "../../animations/canvas/drawn-rows";
import { ClipCanvas } from "../../animations/ui/clip-editor/clip-stage";
import { useOpenedClip } from "../../animations/ui/clip-editor/use-clip-document";
import type { RevisionEntry } from "../../candidates/ui/import-session";
import {
  fitSourceScale,
  usePixelRatio,
} from "../../image-viewer/ui/preview-scale";
import { useGalleryThumbnail } from "../../library/ui/gallery-preview";
import { itemIsPixelArt } from "../../library/ui/gallery-shelf";
import { useCharacter } from "./character-env";

interface Size {
  width: number;
  height: number;
}
export type Side = "left" | "right";

interface PictureProps {
  box: Size;
  /** Keeps a tiny sprite from filling a large box. */
  maxScale?: number;
  /**
   * `image` fits the whole file. `drawn` lets the empty edge around the sprite
   * run out of the box. A side shows that half of the sprite, up close.
   */
  fit?: "image" | "drawn" | Side;
  alt?: string;
}

/** The part of a sprite's height that a close-up of one side shows. */
const closeUp = { height: 0.55, middle: 0.565 };

/** Moves the middle of the drawn pixels just far enough to stay in the box. */
const nudge = (offset: number, drawn: number, box: number) => {
  const slack = Math.max(0, (box - drawn) / 2);
  return -Math.sign(offset) * Math.max(0, Math.abs(offset) - slack);
};

function placed(
  size: Size,
  drawn: DrawnBox,
  { box, maxScale = Infinity, fit = "image" }: Omit<PictureProps, "alt">,
  pixelDpr?: number
): CSSProperties {
  const { left, top, width, height } =
    fit === "image" ? { left: 0, top: 0, ...size } : drawn;
  const side = fit === "left" || fit === "right" ? fit : undefined;
  const fitHeight = side ? height * closeUp.height : height;
  const area = {
    width: Math.min(side ? Infinity : box.width, width * maxScale),
    height: Math.min(box.height, fitHeight * maxScale),
  };
  const scale =
    pixelDpr === undefined
      ? Math.min(area.width / width, area.height / fitHeight)
      : fitSourceScale(area, { width, height: fitHeight }, pixelDpr) / pixelDpr;
  const x = (left + width / 2 - size.width / 2) * scale;
  const y = (top + height / 2 - size.height / 2) * scale;
  const move = side
    ? {
        x: -x + (side === "left" ? 1 : -1) * (box.width / 2),
        y: -y - (closeUp.middle - 0.5) * height * scale,
      }
    : {
        x: nudge(x, width * scale, box.width),
        y: nudge(y, height * scale, box.height),
      };
  return {
    width: size.width * scale,
    height: size.height * scale,
    translate: `${move.x}px ${move.y}px`,
  };
}

function SavedPicture({
  entry,
  alt,
  ...props
}: PictureProps & { entry: RevisionEntry }) {
  const { orpc, projectId } = useCharacter();
  const dpr = usePixelRatio();
  const candidate = entry.revisionResult;
  const { data, isError } = useGalleryThumbnail(
    orpc.library,
    projectId,
    candidate
  );
  const [measured, setMeasured] = useState<{ src: string; drawn: DrawnBox }>();
  if (data === undefined) {
    return (
      <span className="character-picture-missing">
        {isError ? "No image" : ""}
      </span>
    );
  }
  const pixel = itemIsPixelArt({
    kind: "revision",
    entry,
    candidate,
    name: "",
  });
  const drawn = measured?.src === data ? measured.drawn : undefined;
  const whole = props.fit === undefined || props.fit === "image";
  const { width, height } = candidate;
  return (
    <img
      src={data}
      alt={alt}
      data-pixel={pixel}
      style={{
        ...placed(
          { width, height },
          drawn ?? { left: 0, top: 0, width, height },
          props,
          pixel ? dpr : undefined
        ),
        // Hidden until its pixels are measured, so it never jumps.
        visibility: whole || drawn ? undefined : "hidden",
      }}
      onLoad={
        whole
          ? undefined
          : ({ currentTarget }) => {
              setMeasured({ src: data, drawn: drawnBox(currentTarget) });
            }
      }
    />
  );
}

/** The picture of an approved Revision, sized for the box around it. */
export function CharacterPicture({
  entry,
  alt = "",
  ...picture
}: PictureProps & { entry: RevisionEntry | undefined }) {
  return entry === undefined ? (
    <span className="character-picture-missing">No image</span>
  ) : (
    <SavedPicture entry={entry} alt={alt} {...picture} />
  );
}

/** The first visible frame of the approved clip Revision. */
export function ClipPicture({
  clip,
  size,
}: {
  clip: Pick<ClipAsset, "assetId">;
  size: number;
}) {
  const { orpc, projectId } = useCharacter();
  const dpr = usePixelRatio();
  const { data, isError } = useOpenedClip(orpc.clips, projectId, {
    kind: "asset",
    assetId: clip.assetId,
  });
  const base = data?.document.base;
  const frame = base?.frames.find(({ hidden }) => !hidden);
  if (data === undefined || base === undefined || frame === undefined) {
    return (
      <span className="character-picture-missing">
        {isError || data !== undefined ? "No image" : ""}
      </span>
    );
  }
  const { canvas } = base;
  return (
    <span className="character-clip-picture" aria-hidden="true">
      <ClipCanvas
        layers={[{ frame }]}
        canvas={canvas}
        pictures={data.pictures}
        scale={fitSourceScale({ width: size, height: size }, canvas, dpr)}
        label=""
      />
    </span>
  );
}
