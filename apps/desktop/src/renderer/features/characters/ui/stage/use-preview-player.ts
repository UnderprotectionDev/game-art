import type { ClipFrame } from "@gameartcraft/contracts";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/react-store";
import type { RefObject } from "react";

import { acceptsShortcuts, clipShortcuts } from "../../../../shortcuts";
import { advanceClock } from "../../../animations/store/clip-clock-store";
import { keepsSpace } from "../../../animations/ui/clip-editor/clip-keys";
import { usePlaybackTicks } from "../../../animations/ui/clip-editor/use-clip-clock";
import { sheetTransport } from "../../../animations/ui/sprite-sheet/sheet-env";
import { ownSpeed, previewTimeline, retimed } from "../../store/preview-speed";
import type {
  PreviewClock,
  PreviewSpeed,
  PreviewTimeline,
} from "../../store/preview-speed";

type Frames = readonly ClipFrame[];

export interface PreviewPlayer {
  clock: Store<PreviewClock>;
  playing: boolean;
  /** The clip that ends last. It sets the round and the count of steps. */
  lead: PreviewTimeline | undefined;
  /** A clip in the timing that plays. */
  timelineOf: (frames: Frames) => PreviewTimeline;
  speed: PreviewSpeed | undefined;
  loop: boolean;
  setLoop: (loop: boolean) => void;
  setSpeed: (speed: PreviewSpeed | undefined) => void;
  step: (by: 1 | -1) => void;
  toggle: () => void;
}

/** Still at first when the system asks for less motion. */
const openingClock = (): PreviewClock => ({
  playing: !(
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  ),
  ms: 0,
  speed: undefined,
  loop: undefined,
});

/** A focused control keeps its own Space. */
const ownsSpace = (event: KeyboardEvent) =>
  keepsSpace(event) ||
  (event.target instanceof Element &&
    event.target.closest('[role="switch"], [role="checkbox"]') !== null);

const longest = (timelines: readonly PreviewTimeline[]) => {
  const lengthMs = Math.max(...timelines.map((timeline) => timeline.lengthMs));
  return timelines.find((timeline) => timeline.lengthMs === lengthMs);
};

/** One clock for every clip on the screen. All start a round together and each
 * plays its own frames for their own times. A shorter clip waits on its last
 * frame until the longest one ends; it is never stretched. Space works while
 * `surface` is on screen. */
export function usePreviewPlayer({
  clips,
  loops,
  active = true,
  surface,
}: {
  clips: readonly Frames[];
  /** Whether the clips repeat, until the user changes it. */
  loops: boolean;
  active?: boolean;
  surface: RefObject<HTMLElement | null>;
}): PreviewPlayer {
  const clock = useCreateStore<PreviewClock>(openingClock());
  const playing = useSelector(clock, (state) => state.playing);
  const picked = useSelector(clock, (state) => state.speed);
  const loop = useSelector(clock, (state) => state.loop) ?? loops;
  const leadAt = (speed: PreviewSpeed | undefined) =>
    longest(clips.map((frames) => previewTimeline(frames, speed)));
  const lead = leadAt(picked);
  const { step, toggle } = sheetTransport(
    clock,
    lead ?? previewTimeline([], picked)
  );

  usePlaybackTicks(playing && active && lead !== undefined, (elapsed) => {
    clock.setState((state) =>
      advanceClock(state, elapsed, {
        lengthMs: lead?.lengthMs ?? 0,
        loops: loop,
      })
    );
  });
  useHotkeys(
    [
      {
        hotkey: clipShortcuts.play,
        callback: (event) => {
          if (lead !== undefined && !ownsSpace(event)) {
            event.preventDefault();
            toggle();
          }
        },
        options: { preventDefault: false },
      },
    ],
    {
      enabled: () => acceptsShortcuts(surface.current),
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      conflictBehavior: "allow",
    }
  );

  const own = new Set(clips.map(ownSpeed));
  return {
    clock,
    playing,
    lead,
    timelineOf: (frames) => previewTimeline(frames, picked),
    speed: picked ?? (own.size === 1 ? [...own][0] : undefined),
    loop,
    setLoop: (next) => {
      clock.setState((state) => ({ ...state, loop: next }));
    },
    setSpeed: (speed) => {
      const then = leadAt(speed);
      clock.setState((state) => ({
        ...(lead !== undefined && then !== undefined
          ? retimed(state, lead, then)
          : state),
        speed,
      }));
    },
    step: (by) => {
      if (lead !== undefined) {
        step(by);
      }
    },
    toggle,
  };
}

/** The 1-based step the longest clip stands on. */
export const usePreviewStep = ({ clock, lead }: PreviewPlayer) =>
  useSelector(clock, ({ ms }) =>
    lead === undefined ? 0 : lead.placeOf(lead.frameAt(ms)?.id ?? 0)
  );
