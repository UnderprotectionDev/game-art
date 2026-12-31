import type { Store } from "@tanstack/react-store";

import {
  advanceClock,
  initialClock,
} from "../../animations/store/clip-clock-store";
import type {
  ClipClock,
  ClockClip,
} from "../../animations/store/clip-clock-store";
import { clipLength, frameAt } from "./effect";

export const speeds = [
  [0.25, "¼×"],
  [0.5, "½×"],
  [1, "1×"],
] as const;

/** One time for every ground and every Candidate on screen. */
export interface EffectClock extends ClipClock {
  speed: (typeof speeds)[number][0];
}
export type EffectClockStore = Store<EffectClock>;

export const startClock = (playing: boolean): EffectClock => ({
  ...initialClock,
  playing,
  speed: 1,
});

export function advanceEffect(
  clock: EffectClock,
  elapsedMs: number,
  clip: ClockClip
) {
  return advanceClock(clock, elapsedMs * clock.speed, clip);
}

type Frames = readonly { durationMs: number }[];

/** Shows one frame and stops there. */
export function showFrame(
  store: EffectClockStore,
  frames: Frames,
  index: number
) {
  const from = ((index % frames.length) + frames.length) % frames.length;
  store.setState((clock) => ({
    ...clock,
    playing: false,
    ms: clipLength(frames.slice(0, from)),
  }));
}

export function stepFrame(store: EffectClockStore, frames: Frames, by: 1 | -1) {
  showFrame(store, frames, frameAt(frames, store.get().ms).index + by);
}

export function togglePlay(store: EffectClockStore, frames: Frames) {
  store.setState((clock) => ({
    ...clock,
    playing: !clock.playing,
    ms: !clock.playing && clock.ms >= clipLength(frames) ? 0 : clock.ms,
  }));
}
