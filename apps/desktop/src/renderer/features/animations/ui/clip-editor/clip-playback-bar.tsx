import { Button } from "@gameartcraft/ui/components/button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { Repeat } from "lucide-react";
import type { ReactNode } from "react";

import {
  useClipEditor,
  useClipPlayback,
  useClipPosition,
} from "./clip-editor-env";

/** "560 / 720 ms", on its own so a running clock renders nothing else. */
function ClipPosition() {
  const { timeline } = useClipPlayback();
  const ms = useClipPosition();
  return (
    <output className="clip-position" aria-live="off" aria-label="Position">
      {Math.round(ms)} / {timeline.lengthMs} ms
    </output>
  );
}

function RepeatChoice() {
  const { document, act } = useClipEditor();
  return (
    <ToggleGroup
      aria-label="Playback"
      className="clip-repeat"
      value={[document.edit.plays]}
      onValueChange={(next: unknown[]) => {
        const [plays] = next;
        if (
          (plays === "loop" || plays === "once") &&
          plays !== document.edit.plays
        ) {
          void act({ type: "setPlays", plays });
        }
      }}
    >
      <ToggleGroupItem value="loop">
        <Repeat aria-hidden="true" />
        Repeat
      </ToggleGroupItem>
      <ToggleGroupItem value="once">Once</ToggleGroupItem>
    </ToggleGroup>
  );
}

export interface TransportStep {
  label: string;
  run: () => void;
}

/** Back, play and forward, as every clip surface shows them. */
export function TransportButtons({
  playing,
  back,
  toggle,
  forward,
  outlined = false,
}: {
  playing: boolean;
  back: TransportStep;
  toggle: () => void;
  forward: TransportStep;
  /** Play and Pause drawn as lines, like the steps beside them. */
  outlined?: boolean;
}) {
  const shapes = outlined
    ? { play: "M7 5l12 7-12 7z", pause: "M8 5v14M16 5v14" }
    : { play: "M7 4v16l13-8z", pause: "M6 4h4v16H6zM14 4h4v16h-4z" };
  return (
    <>
      <Button
        variant="secondary"
        size="icon-sm"
        aria-label={back.label}
        onClick={() => {
          back.run();
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 5v14L8 12zM5 5v14" />
        </svg>
      </Button>
      <Button
        variant="secondary"
        size="icon-sm"
        className="clip-play"
        aria-label={playing ? "Pause" : "Play"}
        aria-keyshortcuts="Space"
        onClick={toggle}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
          <path
            data-filled={outlined ? undefined : true}
            d={playing ? shapes.pause : shapes.play}
          />
        </svg>
      </Button>
      <Button
        variant="secondary"
        size="icon-sm"
        aria-label={forward.label}
        onClick={() => {
          forward.run();
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 5v14l11-7zM19 5v14" />
        </svg>
      </Button>
    </>
  );
}

/** Transport of the open clip: first, play, last, repeat and position. */
export function ClipPlaybackBar({
  note,
  live = true,
  repeat = true,
  children,
}: {
  /** What the clip does now, after the position. */
  note?: string;
  /** Announce the note when it changes; off while frames fly by. */
  live?: boolean;
  repeat?: boolean;
  /** Hints and actions at the end of the row. */
  children?: ReactNode;
}) {
  const playback = useClipPlayback();
  return (
    <fieldset className="clip-playback" aria-label="Playback controls">
      <TransportButtons
        playing={playback.playing}
        back={{ label: "First frame", run: playback.first }}
        toggle={playback.toggle}
        forward={{ label: "Last frame", run: playback.last }}
      />
      {repeat && <RepeatChoice />}
      <ClipPosition />
      {note !== undefined && (
        <output
          className="clip-playback-note"
          aria-live={live ? "polite" : "off"}
        >
          {note}
        </output>
      )}
      <div className="clip-playback-end">{children}</div>
    </fieldset>
  );
}

/** A framed hint at the end of the transport. */
export function PlaybackHint({ children }: { children: ReactNode }) {
  return <div className="clip-hint">{children}</div>;
}

/** Marks something worth a look; never an error. */
export function NoticeMark() {
  return (
    <svg
      className="clip-notice-mark"
      width="10"
      height="10"
      viewBox="0 0 10 10"
      aria-hidden="true"
    >
      <path d="M5 0.8L9.2 5L5 9.2L0.8 5Z" />
    </svg>
  );
}
