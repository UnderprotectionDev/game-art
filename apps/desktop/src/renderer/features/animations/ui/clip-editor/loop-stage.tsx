import type { ClipTrack } from "@gameartcraft/contracts";
import { useSelector } from "@tanstack/react-store";
import type { ReactNode } from "react";

import { usePixelRatio } from "../../../image-viewer/ui/preview-scale";
import type { ClipPictures } from "../../canvas/clip-painter";
import type { ClipEditorStore } from "../../store/clip-editor-store";
import { clipTimeline } from "../../store/clip-timeline";
import type { LoopClockStore } from "../../store/loop-clock-store";
import { loopFrameAt, placedFrame } from "../../store/loop-tracks";
import type { SharedCanvas } from "../../store/loop-tracks";
import { ClipDot } from "./clip-editor-shell";
import type { ClipTone } from "./clip-editor-shell";
import { ClipCanvas, useStageMeasure } from "./clip-stage";

import "./loop-mode.css";

/** One clip or one state of it, played beside the others. */
export interface LoopSide {
  id: string;
  /** "R1", "Working edit" or "C-211". */
  name: string;
  detail: string;
  tone?: ClipTone;
  track: ClipTrack;
  pictures: ClipPictures;
}

/** "7 frames · 720 ms": what plays. */
export function trackFacts({ frames, lengthMs }: ClipTrack) {
  const count = clipTimeline(frames).playing.length;
  return `${count} ${count === 1 ? "frame" : "frames"} · ${lengthMs} ms`;
}

function LoopPicture({
  side: { track, pictures, name },
  clock,
  canvas,
  scale,
}: {
  side: LoopSide;
  clock: LoopClockStore;
  canvas: SharedCanvas;
  scale: number;
}) {
  const id = useSelector(
    clock,
    (state) => loopFrameAt(track, state.view, state.ms)?.id
  );
  const frame = track.frames.find((candidate) => candidate.id === id);
  return (
    <ClipCanvas
      layers={
        frame === undefined
          ? []
          : [{ frame: placedFrame(frame, track, canvas) }]
      }
      canvas={canvas}
      pictures={pictures}
      scale={scale}
      label={frame === undefined ? name : `${name}, F${frame.id}`}
    />
  );
}

export function StageName({ side }: { side: LoopSide }) {
  return (
    <p className="loop-stage-name">
      {side.tone !== undefined && <ClipDot tone={side.tone} />}
      <b>{side.name}</b>
      <span>{side.detail}</span>
    </p>
  );
}

/** The well one clip plays in, at the scale and time of the others. */
export function LoopStage({
  store,
  side,
  clock,
  canvas,
  scale,
  chosen = false,
  badge,
}: {
  store: ClipEditorStore;
  side: LoopSide;
  clock: LoopClockStore;
  canvas: SharedCanvas;
  scale: number;
  chosen?: boolean;
  badge?: ReactNode;
}) {
  const top = (canvas.root.y * scale) / usePixelRatio();
  return (
    <section
      className="loop-stage"
      aria-label={side.name}
      data-chosen={chosen || undefined}
      ref={useStageMeasure(store)}
    >
      <StageName side={side} />
      {badge}
      <div className="loop-stage-view">
        <div>
          <LoopPicture {...{ side, clock, canvas, scale }} />
          <span className="loop-ground" style={{ top }} aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
