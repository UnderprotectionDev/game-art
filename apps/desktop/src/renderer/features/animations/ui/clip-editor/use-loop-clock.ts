import type { ClipTrack } from "@gameartcraft/contracts";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { RefObject } from "react";

import { acceptsShortcuts, clipShortcuts } from "../../../../shortcuts";
import { advanceLoopClock, loopTransport } from "../../store/loop-clock-store";
import type { LoopClock, LoopClockStore } from "../../store/loop-clock-store";
import { playedSpan } from "../../store/loop-tracks";
import { usePlaybackTicks } from "./use-clip-clock";

/** Plays by itself, slowly around the loop point, unless motion is unwanted. */
export function useLoopClock(tracks: readonly ClipTrack[]) {
  const clock = useCreateStore<LoopClock>({
    playing: !(
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
    ),
    speed: 0.25,
    view: "point",
    ms: playedSpan("point", tracks).fromMs,
  });
  const playing = useSelector(clock, (state) => state.playing);
  usePlaybackTicks(playing && tracks.length > 0, (elapsed) => {
    clock.setState((state) => advanceLoopClock(state, elapsed, tracks));
  });
  return clock;
}

/** Space plays every clip on screen. */
export function useLoopSpace(
  surface: RefObject<HTMLElement | null>,
  clock: LoopClockStore,
  tracks: readonly ClipTrack[]
) {
  useHotkeys(
    [
      {
        hotkey: clipShortcuts.play,
        callback: (event) => {
          // A focused control keeps its own Space.
          if (
            event.target instanceof Element &&
            event.target.closest(
              'button, a, input, textarea, select, [role="radio"]'
            ) !== null
          ) {
            return;
          }
          event.preventDefault();
          loopTransport(clock, tracks).toggle();
        },
      },
    ],
    {
      enabled: () => tracks.length > 0 && acceptsShortcuts(surface.current),
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      preventDefault: false,
      conflictBehavior: "allow",
    }
  );
}
