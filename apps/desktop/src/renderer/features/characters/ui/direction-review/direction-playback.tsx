import type { ClipFrame, ClipTrack, OpenedClip } from "@gameartcraft/contracts";
import { useSelector } from "@tanstack/react-store";
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";

import {
  paintClip,
  pictureImage,
} from "../../../animations/canvas/clip-painter";
import type { ClipPictures } from "../../../animations/canvas/clip-painter";
import { drawnBox } from "../../../animations/canvas/drawn-rows";
import {
  placedFrame,
  sharedCanvas,
} from "../../../animations/store/loop-tracks";
import type { SharedCanvas } from "../../../animations/store/loop-tracks";
import { ClipCanvas } from "../../../animations/ui/clip-editor/clip-stage";
import type { PreviewPlayer } from "../stage/use-preview-player";
import { reviewedTrack } from "./direction-model";

/** The frame of `track` at the place of the shared clock. */
export function useStepFrame(
  { clock, timelineOf }: PreviewPlayer,
  track: ClipTrack
) {
  const timeline = timelineOf(track.frames);
  const place = useSelector(clock, ({ ms }) =>
    timeline.placeOf(timeline.frameAt(ms)?.id ?? 0)
  );
  return { frame: timeline.playing[place - 1], place };
}

/** One clip on the screen, placed so its feet share a ground line. */
export interface PlacedClip {
  track: ClipTrack;
  pictures: ClipPictures;
  shared: SharedCanvas;
}

export const placeClips = (opened: readonly OpenedClip[]) => {
  const tracks = opened.map(({ document }) => reviewedTrack(document));
  const shared = sharedCanvas(tracks);
  return (clip: OpenedClip): PlacedClip => ({
    track: reviewedTrack(clip.document),
    pictures: clip.pictures,
    shared,
  });
};

/** A frame as large as CSS makes its longest side. */
export function ClipPicture({
  clip: { track, pictures, shared },
  frame,
  label,
}: {
  clip: PlacedClip;
  frame: ClipFrame;
  label: string;
}) {
  const { width, height } = shared;
  const size: CSSProperties & Record<"--across", number> = {
    "--across": width / Math.max(width, height),
  };
  return (
    <div className="direction-picture" style={size}>
      <ClipCanvas
        layers={[{ frame: placedFrame(frame, track, shared) }]}
        canvas={shared}
        pictures={pictures}
        label={label}
      />
    </div>
  );
}

export function PlayingClip({
  clip,
  player,
  name,
}: {
  clip: PlacedClip;
  player: PreviewPlayer;
  name: string;
}) {
  const { track, pictures } = clip;
  const { frame, place } = useStepFrame(player, track);
  // Decoded ahead, so the first round doesn't blink.
  useEffect(() => {
    for (const { picture } of track.frames) {
      pictureImage(pictures, picture);
    }
  }, [track, pictures]);
  return frame === undefined ? null : (
    <ClipPicture clip={clip} frame={frame} label={`${name}, frame ${place}`} />
  );
}

const cropHeight = 84;
const cropScale = 3;
/** Two crops side by side, each this wide. */
const cropWidth = 132;
/** The closer crop cuts at most two columns from each side of a drawing. */
const closeColumns = 48;
/** Rows of feet left out, so the hands get the room. */
const footRows = 3;

/** How many columns the drawing takes, once its pictures are read. */
function useDrawnColumns({ track, pictures }: PlacedClip) {
  const [columns, setColumns] = useState(0);
  useEffect(() => {
    let live = true;
    const read = async () => {
      const images = track.frames
        .filter(({ hidden }) => !hidden)
        .flatMap(({ picture }) => pictureImage(pictures, picture) ?? []);
      try {
        await Promise.all(
          images.map(async (image) => {
            await image.decode();
          })
        );
      } catch {
        // An unreadable picture has no columns to keep in sight.
      }
      if (live) {
        setColumns(
          Math.max(0, ...images.map((image) => drawnBox(image).width))
        );
      }
    };
    void read();
    return () => {
      live = false;
    };
  }, [track, pictures]);
  return columns;
}

/** The body above the feet, enlarged, so a hand can be told from the other. */
export function PlayingCrop({
  clip,
  player,
}: {
  clip: PlacedClip;
  player: PreviewPlayer;
}) {
  const { track, pictures, shared } = clip;
  const { frame } = useStepFrame(player, track);
  // A carried item can reach past the closer crop.
  const scale =
    useDrawnColumns(clip) > closeColumns ? cropScale - 1 : cropScale;
  const width = cropWidth / scale;
  const height = cropHeight / scale;
  const start = {
    left: Math.round(width / 2) - shared.root.x,
    top: height + footRows - shared.root.y,
  };
  return (
    <canvas
      aria-hidden="true"
      width={width}
      height={height}
      ref={(canvas) =>
        canvas === null || frame === undefined
          ? undefined
          : paintClip(
              canvas,
              [{ frame: placedFrame(frame, track, shared) }],
              pictures,
              start
            )
      }
    />
  );
}
