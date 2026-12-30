import type { Facing, OpenedClip } from "@gameartcraft/contracts";
import { useEffect } from "react";
import type { RefObject } from "react";

import { pictureImage } from "../../../animations/canvas/clip-painter";
import type { PreviewTimeline } from "../../store/preview-speed";
import { usePreviewPlayer } from "../stage/use-preview-player";
import type { PreviewPlayer } from "../stage/use-preview-player";
import { shownTrack } from "./clips-data";
import type { ClipReading } from "./clips-data";

export interface PlayingClip {
  opened: OpenedClip;
  timeline: PreviewTimeline;
}

export interface ClipsPlayer extends PreviewPlayer {
  clips: ReadonlyMap<Facing, PlayingClip>;
  /** Whether every clip has the same frames at the same times. */
  even: boolean;
}

const times = ({ timeline: { playing } }: PlayingClip) =>
  playing.map(({ durationMs }) => durationMs).join(",");

/** Every direction of an action on one clock. */
export function useClipsPlayer({
  readings,
  ...options
}: {
  readings: ReadonlyMap<Facing, ClipReading>;
  loops: boolean;
  active: boolean;
  surface: RefObject<HTMLElement | null>;
}): ClipsPlayer {
  const open = [...readings].flatMap(([facing, reading]) =>
    reading.state === "open" ? [{ facing, opened: reading.opened }] : []
  );
  const player = usePreviewPlayer({
    clips: open.map(({ opened }) => shownTrack(opened).frames),
    ...options,
  });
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
  const clips = new Map(
    open.map(({ facing, opened }) => [
      facing,
      { opened, timeline: player.timelineOf(shownTrack(opened).frames) },
    ])
  );
  return {
    ...player,
    clips,
    even: new Set([...clips.values()].map(times)).size < 2,
  };
}
