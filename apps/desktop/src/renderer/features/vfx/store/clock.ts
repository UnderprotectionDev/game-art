import type { Store } from "@tanstack/react-store";

import {
  advanceClock,
  initialClock,
} from "../../animations/store/clip-clock-store";
import type {
  ClipClock,
  ClockClip,
} from "../../animations/store/clip-clock-store";
import { effectTimeline } from "./effect";
import type { Timed } from "./effect";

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

/** Shows one frame and stops there. */
export function showFrame(
  store: EffectClockStore,
  frames: Timed,
  index: number
) {
  const from = ((index % frames.length) + frames.length) % frames.length;
  store.setState((clock) => ({
    ...clock,
    playing: false,
    ms: effectTimeline(frames).startOf(from),
  }));
}

export function stepFrame(store: EffectClockStore, frames: Timed, by: 1 | -1) {
  showFrame(store, frames, effectTimeline(frames).indexAt(store.get().ms) + by);
}

export function togglePlay(store: EffectClockStore, frames: Timed) {
  const { lengthMs } = effectTimeline(frames);
  store.setState((clock) => ({
    ...clock,
    playing: !clock.playing,
    ms: !clock.playing && clock.ms >= lengthMs ? 0 : clock.ms,
  }));
}
