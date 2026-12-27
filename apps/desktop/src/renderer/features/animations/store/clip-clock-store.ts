/** Where playback stands. The loop view narrows it to the seam. */
export interface ClipClock {
  playing: boolean;
  /** Position in the clip without hidden frames. */
  ms: number;
  speed: 1 | 0.5 | 0.25 | "step";
  /** Replays only this part. `toMs` runs past the length over the seam. */
  range: { fromMs: number; toMs: number } | null;
}

export const initialClock: ClipClock = {
  playing: false,
  ms: 0,
  speed: 1,
  range: null,
};

/** One loop's length and whether it starts again at its end. */
export interface ClockClip {
  lengthMs: number;
  loops: boolean;
}

/** The position inside the clip, also while a range runs over its end. */
export function clipMs({ ms }: Pick<ClipClock, "ms">, lengthMs: number) {
  return ms < lengthMs ? ms : ms % lengthMs;
}

export function advanceClock(
  clock: ClipClock,
  elapsedMs: number,
  { lengthMs, loops }: ClockClip
): ClipClock {
  const step = elapsedMs * (clock.speed === "step" ? 0 : clock.speed);
  if (clock.range !== null) {
    const { fromMs, toMs } = clock.range;
    const span = Math.max(1, toMs - fromMs);
    let start = clock.ms;
    if (start < fromMs) {
      start = start + lengthMs < toMs ? start + lengthMs : fromMs;
    }
    return { ...clock, ms: fromMs + ((start + step - fromMs) % span) };
  }
  const ms = clock.ms + step;
  if (ms < lengthMs) {
    return { ...clock, ms };
  }
  return loops
    ? { ...clock, ms: ms % lengthMs }
    : { ...clock, ms: lengthMs, playing: false };
}
