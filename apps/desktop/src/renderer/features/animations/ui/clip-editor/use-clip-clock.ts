import { useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/react-store";
import { useEffect, useEffectEvent } from "react";

import { advanceClock } from "../../store/clip-clock-store";
import type { ClipClock, ClockClip } from "../../store/clip-clock-store";

/** Reports the time between frames while something plays. */
export function usePlaybackTicks(
  playing: boolean,
  onTick: (elapsedMs: number) => void
) {
  const tick = useEffectEvent(onTick);
  useEffect(() => {
    if (!playing) {
      return () => {
        /* Nothing moves. */
      };
    }
    let last: number | undefined;
    let request = requestAnimationFrame(function step(now) {
      if (last !== undefined) {
        tick(now - last);
      }
      last = now;
      request = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(request);
    };
  }, [playing]);
}

/** Moves a clock forward while it plays. One clock can drive several clips:
 * each reads its own frame from the same position. */
export function useClipClock(
  clock: Store<ClipClock>,
  clip: ClockClip,
  onEnd?: () => void
) {
  const playing = useSelector(clock, (state) => state.playing);
  usePlaybackTicks(playing, (elapsed) => {
    clock.setState((state) => advanceClock(state, elapsed, clip));
    if (!clock.get().playing) {
      onEnd?.();
    }
  });
}
