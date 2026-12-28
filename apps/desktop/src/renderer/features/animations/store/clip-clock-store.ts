/** Where playback stands. */
export interface ClipClock {
  playing: boolean;
  /** Position in the clip without hidden frames. */
  ms: number;
}

export const initialClock: ClipClock = { playing: false, ms: 0 };

/** One loop's length and whether it starts again at its end. */
export interface ClockClip {
  lengthMs: number;
  loops: boolean;
}

export function advanceClock(
  clock: ClipClock,
  elapsedMs: number,
  { lengthMs, loops }: ClockClip
): ClipClock {
  const ms = clock.ms + elapsedMs;
  if (ms < lengthMs) {
    return { ...clock, ms };
  }
  return loops
    ? { ...clock, ms: ms % lengthMs }
    : { ...clock, ms: lengthMs, playing: false };
}
