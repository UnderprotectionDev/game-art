import type { ClipFrame } from "@gameartcraft/contracts";

import type { ClipClock } from "../../animations/store/clip-clock-store";
import { clipTimeline } from "../../animations/store/clip-timeline";
import type { ClipTimeline } from "../../animations/store/clip-timeline";

export const previewSpeeds = [8, 10, 12] as const;
export type PreviewSpeed = (typeof previewSpeeds)[number];

/** The clock of a preview. What the user picked goes over the clips' own. */
export interface PreviewClock extends ClipClock {
  speed: PreviewSpeed | undefined;
  loop: boolean | undefined;
}

/** Whole milliseconds, as the clock rounds down when it pauses. */
const frameMs = (speed: PreviewSpeed) => Math.round(1000 / speed);

/** The speed the clip was approved with, when all its frames share one. */
export function ownSpeed(frames: readonly ClipFrame[]) {
  return previewSpeeds.find((speed) =>
    frames.every(
      ({ hidden, durationMs }) => hidden || durationMs === frameMs(speed)
    )
  );
}

/** The clip in its own timing, or with every frame at one speed. */
export function previewTimeline(
  frames: readonly ClipFrame[],
  speed: PreviewSpeed | undefined
) {
  return clipTimeline(
    speed === undefined
      ? frames
      : frames.map((frame) => ({ ...frame, durationMs: frameMs(speed) }))
  );
}
export type PreviewTimeline = ClipTimeline;

/** Moves the clock to another timing without leaving the frame it shows. */
export function retimed<Clock extends ClipClock>(
  clock: Clock,
  from: PreviewTimeline,
  to: PreviewTimeline
): Clock {
  const { ms } = clock;
  const frame = from.frameAt(ms);
  return {
    ...clock,
    ms:
      frame === undefined || ms >= from.lengthMs
        ? to.lengthMs
        : to.startOf(frame.id),
  };
}
