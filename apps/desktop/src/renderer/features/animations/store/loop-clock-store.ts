import type { ClipTrack } from "@gameartcraft/contracts";
import type { Store } from "@tanstack/react-store";

import type { ClipClock } from "./clip-clock-store";
import { lastFrames, nextChange, playedSpan } from "./loop-tracks";
import type { LoopView } from "./loop-tracks";

/** One time for every clip on screen, counted from their loop points. */
export interface LoopClock extends Pick<ClipClock, "playing" | "speed"> {
  view: LoopView;
  /** Below 0 before the loop point. */
  ms: number;
}
export type LoopClockStore = Store<LoopClock>;

export function advanceLoopClock(
  clock: LoopClock,
  elapsedMs: number,
  tracks: readonly ClipTrack[]
): LoopClock {
  const { fromMs, toMs } = playedSpan(clock.view, tracks);
  const step = clock.speed === "step" ? 0 : elapsedMs * clock.speed;
  const from = clock.ms < fromMs || clock.ms >= toMs ? fromMs : clock.ms;
  return { ...clock, ms: fromMs + ((from - fromMs + step) % (toMs - fromMs)) };
}

const rest = (clock: LoopClock): LoopClock => ({
  ...clock,
  playing: false,
  ms: Math.floor(clock.ms),
});

export function loopTransport(
  store: LoopClockStore,
  tracks: readonly ClipTrack[]
) {
  const seek = (ms: number) => {
    store.setState((clock) => ({ ...clock, ms, playing: false }));
  };
  return {
    first: () => {
      seek(0);
    },
    last: () => {
      seek(lastFrames(tracks, store.get().view));
    },
    toggle: () => {
      const { playing, speed, view, ms } = store.get();
      if (playing) {
        store.setState(rest);
      } else if (speed === "step") {
        seek(nextChange(tracks, view, ms));
      } else {
        store.setState((clock) => ({ ...clock, playing: true }));
      }
    },
    /** From the start of the loop point view. Step waits there. */
    replay: () => {
      store.setState((clock) => ({
        ...clock,
        view: "point",
        ms: playedSpan("point", tracks).fromMs,
        playing: clock.speed !== "step",
      }));
    },
    show: (view: LoopView) => {
      store.setState((clock) => ({
        ...clock,
        view,
        ms: playedSpan(view, tracks).fromMs,
      }));
    },
    setSpeed: (speed: LoopClock["speed"]) => {
      store.setState((clock) =>
        speed === "step" ? { ...rest(clock), speed } : { ...clock, speed }
      );
    },
  };
}
