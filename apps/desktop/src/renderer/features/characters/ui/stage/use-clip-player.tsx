import type { ClipTrack } from "@gameartcraft/contracts";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useState } from "react";
import type { RefObject } from "react";

import { acceptsShortcuts, clipShortcuts } from "../../../../shortcuts";
import type { ClipClock } from "../../../animations/store/clip-clock-store";
import { keepsSpace } from "../../../animations/ui/clip-editor/clip-keys";
import { useClipClock } from "../../../animations/ui/clip-editor/use-clip-clock";
import { sheetTransport } from "../../../animations/ui/sprite-sheet/sheet-env";
import { ownSpeed, previewTimeline, retimed } from "../../store/preview-speed";
import type { PreviewSpeed } from "../../store/preview-speed";
import { PlayerBar } from "./player-bar";

export function openingClock(): ClipClock {
  const still =
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  return { playing: !still, ms: 0 };
}

/** A focused control keeps its own Space. */
export const ownsSpace = (event: KeyboardEvent) =>
  keepsSpace(event) ||
  (event.target instanceof Element &&
    event.target.closest('[role="switch"], [role="checkbox"]') !== null);

/** Plays one track. Space works while `surface` is on screen. */
export function useClipPlayer(
  { frames, plays }: Pick<ClipTrack, "frames" | "plays">,
  surface: RefObject<HTMLElement | null>
) {
  const [picked, setPicked] = useState<PreviewSpeed>();
  const [loop, setLoop] = useState(plays === "loop");
  const clock = useCreateStore<ClipClock>(openingClock());
  const timeline = previewTimeline(frames, picked);
  const { step, toggle } = sheetTransport(clock, timeline);
  const playing = useSelector(clock, (state) => state.playing);
  const place = useSelector(clock, ({ ms }) =>
    timeline.placeOf(timeline.frameAt(ms)?.id ?? 0)
  );

  useClipClock(clock, { lengthMs: timeline.lengthMs, loops: loop });
  useHotkeys(
    [
      {
        hotkey: clipShortcuts.play,
        callback: (event) => {
          if (!ownsSpace(event)) {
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
  return {
    frame: timeline.playing[place - 1],
    place,
    bar: (
      <PlayerBar
        playing={playing}
        onToggle={toggle}
        onStep={(by) => {
          step(by);
        }}
        place={place}
        count={timeline.playing.length}
        speed={picked ?? ownSpeed(frames)}
        onSpeed={(speed) => {
          const next = previewTimeline(frames, speed);
          clock.setState((state) => retimed(state, timeline, next));
          setPicked(speed);
        }}
        loop={loop}
        onLoop={setLoop}
      />
    ),
  };
}
