import type { ClipFrame, Facing, OpenedClip } from "@gameartcraft/contracts";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/react-store";
import { useEffect, useState } from "react";
import type { RefObject } from "react";

import { acceptsShortcuts, clipShortcuts } from "../../../../shortcuts";
import { pictureImage } from "../../../animations/canvas/clip-painter";
import { advanceClock } from "../../../animations/store/clip-clock-store";
import type { ClipClock } from "../../../animations/store/clip-clock-store";
import type { clipTimeline } from "../../../animations/store/clip-timeline";
import { usePlaybackTicks } from "../../../animations/ui/clip-editor/use-clip-clock";
import { sheetTransport } from "../../../animations/ui/sprite-sheet/sheet-env";
import { ownSpeed, previewTimeline, retimed } from "../../store/preview-speed";
import type { PreviewSpeed } from "../../store/preview-speed";
import { openingClock, ownsSpace } from "../stage/use-clip-player";
import { shownTrack } from "./clips-data";
import type { ClipReading } from "./clips-data";

type Timeline = ReturnType<typeof clipTimeline>;

export interface PlayingClip {
  opened: OpenedClip;
  timeline: Timeline;
}

export interface ClipsPlayer {
  clock: Store<ClipClock>;
  playing: boolean;
  clips: ReadonlyMap<Facing, PlayingClip>;
  /** The clip that ends last. It sets the round and the count of steps. */
  lead?: Timeline;
  /** Whether every clip has the same frames at the same times. */
  even: boolean;
  speed: PreviewSpeed | undefined;
  loop: boolean;
  setLoop: (loop: boolean) => void;
  setSpeed: (speed: PreviewSpeed | undefined) => void;
  step: (by: 1 | -1) => void;
  toggle: () => void;
}

const framesOf = ({ opened }: { opened: OpenedClip }): readonly ClipFrame[] =>
  shownTrack(opened).frames;

const times = ({ playing }: Timeline) =>
  playing.map(({ durationMs }) => durationMs).join(",");

const longest = (timelines: readonly Timeline[]) => {
  const lengthMs = Math.max(...timelines.map((timeline) => timeline.lengthMs));
  return timelines.find((timeline) => timeline.lengthMs === lengthMs);
};

/** One clock for every direction. All clips start a round together and each
 * plays its own frames for their own times. A shorter clip waits on its last
 * frame until the longest one ends; it is never stretched. */
export function useClipsPlayer({
  readings,
  loops,
  active,
  surface,
}: {
  readings: ReadonlyMap<Facing, ClipReading>;
  /** Whether the action repeats, until the user changes it. */
  loops: boolean;
  active: boolean;
  surface: RefObject<HTMLElement | null>;
}): ClipsPlayer {
  const [speed, setSpeed] = useState<PreviewSpeed>();
  const [loop, setLoop] = useState<boolean>();
  const clock = useCreateStore<ClipClock>(openingClock());
  const playing = useSelector(clock, (state) => state.playing);
  const open = [...readings].flatMap(([facing, reading]) =>
    reading.state === "open" ? [{ facing, opened: reading.opened }] : []
  );
  const timelines = (wanted: PreviewSpeed | undefined) =>
    open.map((clip) => previewTimeline(framesOf(clip), wanted));
  const current = timelines(speed);
  const lead = longest(current);
  const repeats = loop ?? loops;
  const { step, toggle } = sheetTransport(
    clock,
    lead ?? previewTimeline([], speed)
  );

  usePlaybackTicks(playing && active && lead !== undefined, (elapsed) => {
    clock.setState((state) =>
      advanceClock(state, elapsed, {
        lengthMs: lead?.lengthMs ?? 0,
        loops: repeats,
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
  // Decoded ahead, so the first round doesn't blink.
  useEffect(() => {
    for (const reading of readings.values()) {
      if (reading.state === "open") {
        for (const { picture } of shownTrack(reading.opened).frames) {
          pictureImage(reading.opened.pictures, picture);
        }
      }
    }
  }, [readings]);

  const own = new Set(open.map((clip) => ownSpeed(framesOf(clip))));
  return {
    clock,
    playing,
    clips: new Map(
      open.flatMap(({ facing, opened }, index) => {
        const timeline = current[index];
        return timeline === undefined
          ? []
          : [[facing, { opened, timeline }] as const];
      })
    ),
    lead,
    even: new Set(current.map(times)).size < 2,
    speed: speed ?? (own.size === 1 ? [...own][0] : undefined),
    loop: repeats,
    setLoop,
    setSpeed: (next) => {
      const then = longest(timelines(next));
      if (lead !== undefined && then !== undefined) {
        clock.setState((state) => retimed(state, lead, then));
      }
      setSpeed(next);
    },
    step: (by) => {
      if (lead !== undefined) {
        step(by);
      }
    },
    toggle,
  };
}

/** The 1-based step every clip stands on. */
export const useClipsStep = ({ clock, lead }: ClipsPlayer) =>
  useSelector(clock, ({ ms }) =>
    lead === undefined ? 0 : lead.placeOf(lead.frameAt(ms)?.id ?? 0)
  );
