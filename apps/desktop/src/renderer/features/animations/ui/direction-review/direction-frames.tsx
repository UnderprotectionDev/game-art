import type { Facing } from "@gameartcraft/contracts";
import type { CSSProperties } from "react";

import { previewTimeline } from "../../../characters/store/preview-speed";
import { facingWords } from "../../../characters/ui/views/view-words";
import { ClipPicture, useStepFrame } from "./direction-playback";
import type { PlacedClip, Playback } from "./direction-playback";

/** One clip and the names its row and tiles carry. */
export interface FrameRow {
  clip: PlacedClip;
  facing: Facing;
  /** "C-322" or "A-41/R1" */
  label: string;
  isNew: boolean;
}

function Row({
  row: { clip, facing, label, isNew },
  playback,
}: {
  row: FrameRow;
  playback: Playback;
}) {
  const { place } = useStepFrame(playback, clip.track);
  const { playing } = previewTimeline(clip.track.frames, undefined);
  const { short, name } = facingWords[facing];
  return (
    <section
      className="direction-frames-row"
      data-new={isNew || undefined}
      aria-label={`${name} frames`}
    >
      <header>
        <strong>
          <i aria-hidden="true" /> {short}
          {isNew && ", new"}
        </strong>
        <span>{label}</span>
      </header>
      <ol>
        {playing.map((frame, index) => (
          <li
            key={frame.id}
            aria-current={index + 1 === place ? "step" : undefined}
          >
            <ClipPicture
              clip={clip}
              frame={frame}
              label={`${name}, frame ${index + 1}`}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The new clip's frames over the ones they should match. */
export function DirectionFrames({
  rows,
  playback,
}: {
  rows: readonly FrameRow[];
  playback: Playback;
}) {
  const { place } = useStepFrame(playback, playback.fresh);
  const { playing } = previewTimeline(playback.fresh.frames, undefined);
  const columns: CSSProperties & Record<"--columns", number> = {
    "--columns": Math.max(
      ...rows.map(
        ({ clip }) => clip.track.frames.filter(({ hidden }) => !hidden).length
      )
    ),
  };
  return (
    <div className="direction-frames" style={columns}>
      <div className="direction-frames-time" aria-hidden="true">
        {playing.map(({ id }, index) => (
          <i key={id} data-current={index + 1 === place || undefined} />
        ))}
      </div>
      {rows.map((row) => (
        <Row key={row.facing} row={row} playback={playback} />
      ))}
    </div>
  );
}
